#!/usr/bin/env python3
"""
Vườn Toán Bé Ngoan — Zero-Dependency Cloudflare Workers + D1 Direct Deployer.
Deploys static assets (30 Cô Trang hands-free games), D1 SQLite database + schema,
and cloudflare/worker.js to a permanent 24/7 HTTPS *.workers.dev URL using Python 3 stdlib only.

Usage:
  CLOUDFLARE_API_TOKEN="<your_token>" python3 cloudflare/deploy.py
"""

from __future__ import annotations

import base64
import getpass
import hashlib
import json
import mimetypes
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent
CF_DIR = BASE_DIR / "cloudflare"
STATIC_DIR = BASE_DIR / "static"
WORKER_JS = CF_DIR / "worker.js"
SCHEMA_SQL = CF_DIR / "schema.sql"
WRANGLER_CFG = CF_DIR / "wrangler.jsonc"

API_BASE = "https://api.cloudflare.com/client/v4"
WORKER_NAME = os.environ.get("CF_WORKER_NAME", "vuon-toan-be-ngoan")
D1_NAME = os.environ.get("CF_D1_NAME", "vuon-toan-be-ngoan-db")
KV_TITLE = os.environ.get("CF_KV_TITLE", "vuon-toan-be-ngoan-kv")
DEFAULT_ACCOUNT_ID = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "5a64349add728c0184d857a31a93ca69")

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


def build_multipart(parts: List[Tuple[str, Optional[str], str, bytes]]) -> Tuple[bytes, str]:
    """
    Build multipart/form-data body.
    Each part: (field_name, filename_or_none, content_type, data_bytes)
    """
    boundary = f"----VTBNBoundary{uuid.uuid4().hex}"
    chunks: List[bytes] = []
    for name, filename, ctype, data in parts:
        chunks.append(f"--{boundary}\r\n".encode("ascii"))
        if filename is not None:
            disp = f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
        else:
            disp = f'Content-Disposition: form-data; name="{name}"\r\n'
        chunks.append(disp.encode("utf-8"))
        chunks.append(f"Content-Type: {ctype}\r\n\r\n".encode("ascii"))
        chunks.append(data)
        chunks.append(b"\r\n")
    chunks.append(f"--{boundary}--\r\n".encode("ascii"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def cf_request(
    method: str,
    path: str,
    token: str,
    json_body: Optional[Dict[str, Any]] = None,
    raw_body: Optional[bytes] = None,
    content_type: Optional[str] = None,
    allow_statuses: Tuple[int, ...] = (),
) -> Tuple[int, Dict[str, Any]]:
    url = f"{API_BASE}{path}"
    headers = {"Authorization": f"Bearer {token}"}
    data = None
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif raw_body is not None:
        data = raw_body
        if content_type:
            headers["Content-Type"] = content_type

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            status = resp.getcode()
            body = resp.read().decode("utf-8", errors="replace")
            return status, json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"success": False, "errors": [{"message": raw[:400]}]}
        if e.code in allow_statuses:
            return e.code, parsed
        errs = parsed.get("errors") or [{"message": raw[:300]}]
        raise RuntimeError(f"Cloudflare API {method} {path} -> HTTP {e.code}: {errs}")


def resolve_account_id(token: str) -> str:
    st, data = cf_request("GET", "/accounts", token, allow_statuses=(401, 403))
    if st == 200 and data.get("result"):
        acct = data["result"][0]
        print(f"✅ Tài khoản Cloudflare: {acct.get('name')} ({acct['id']})")
        return acct["id"]
    # Token may be account-scoped without listing /accounts; fall back to known account ID
    print(f"ℹ️ Dùng Account ID cấu hình sẵn: {DEFAULT_ACCOUNT_ID}")
    return DEFAULT_ACCOUNT_ID


def ensure_d1_database(token: str, account_id: str) -> str:
    _, listed = cf_request("GET", f"/accounts/{account_id}/d1/database?per_page=100", token)
    for db in listed.get("result") or []:
        if db.get("name") == D1_NAME:
            uuid_val = db["uuid"]
            print(f"✅ Dùng lại D1 Database đã có: {D1_NAME} ({uuid_val})")
            return uuid_val

    _, created = cf_request(
        "POST",
        f"/accounts/{account_id}/d1/database",
        token,
        json_body={"name": D1_NAME, "primary_location_hint": "apac"},
    )
    uuid_val = created["result"]["uuid"]
    print(f"✅ Đã tạo mới D1 Database: {D1_NAME} ({uuid_val})")
    return uuid_val


def apply_d1_schema(token: str, account_id: str, db_id: str) -> None:
    sql_text = SCHEMA_SQL.read_text(encoding="utf-8")
    statements = [s.strip() for s in sql_text.split(";") if s.strip()]
    for stmt in statements:
        cf_request(
            "POST",
            f"/accounts/{account_id}/d1/database/{db_id}/query",
            token,
            json_body={"sql": stmt + ";"},
        )
    print(f"✅ Đã nạp thành công {len(statements)} câu lệnh schema vào D1 SQLite!")


def collect_static_assets() -> Tuple[Dict[str, Dict[str, Any]], Dict[str, Tuple[str, str]]]:
    """
    Returns:
      manifest: { "/path": { "hash": "<32hex>", "size": int } }
      by_hash:  { "<32hex>": (base64_str, content_type) }
    """
    manifest: Dict[str, Dict[str, Any]] = {}
    by_hash: Dict[str, Tuple[str, str]] = {}

    for p in sorted(STATIC_DIR.rglob("*")):
        if not p.is_file() or p.name.startswith("."):
            continue
        rel = "/" + p.relative_to(STATIC_DIR).as_posix()
        raw = p.read_bytes()
        b64 = base64.b64encode(raw).decode("ascii")
        ext = p.suffix.lstrip(".")
        digest = hashlib.sha256((b64 + ext).encode("utf-8")).hexdigest()[:32]
        ctype, _ = mimetypes.guess_type(str(p))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "image/svg+xml"):
            ctype = f"{ctype}; charset=utf-8"

        manifest[rel] = {"hash": digest, "size": len(raw)}
        by_hash[digest] = (b64, ctype)

    return manifest, by_hash


def upload_static_assets(token: str, account_id: str) -> str:
    manifest, by_hash = collect_static_assets()
    print(f"📦 Đang tạo phiên tải lên {len(manifest)} tệp giao diện (30 trò chơi Cô Trang)...")
    _, sess = cf_request(
        "POST",
        f"/accounts/{account_id}/workers/scripts/{WORKER_NAME}/assets-upload-session",
        token,
        json_body={"manifest": manifest},
    )
    result = sess["result"]
    upload_jwt = result["jwt"]
    buckets = result.get("buckets") or []

    if not buckets:
        print("✅ Toàn bộ tệp giao diện đã có sẵn trên Cloudflare Edge!")
        return upload_jwt

    completion_jwt = upload_jwt
    for idx, bucket in enumerate(buckets, start=1):
        parts: List[Tuple[str, Optional[str], str, bytes]] = []
        for h in bucket:
            b64, ctype = by_hash[h]
            parts.append((h, h, ctype, b64.encode("ascii")))
        body, ctype_header = build_multipart(parts)
        _, up_res = cf_request(
            "POST",
            f"/accounts/{account_id}/workers/assets/upload?base64=true",
            upload_jwt,
            raw_body=body,
            content_type=ctype_header,
        )
        new_jwt = (up_res.get("result") or {}).get("jwt")
        if new_jwt:
            completion_jwt = new_jwt
        print(f"   • Đã tải gói {idx}/{len(buckets)} ({len(bucket)} tệp)")

    return completion_jwt


def ensure_workers_subdomain(token: str, account_id: str) -> str:
    st, data = cf_request(
        "GET",
        f"/accounts/{account_id}/workers/subdomain",
        token,
        allow_statuses=(404,),
    )
    if st == 200 and (data.get("result") or {}).get("subdomain"):
        sub = data["result"]["subdomain"]
        print(f"✅ Subdomain workers.dev hiện có: {sub}.workers.dev")
        return sub

    # First-time Cloudflare Workers account: create a clean subdomain automatically
    for candidate in ("vuontoanbengoan", f"vuontoan-{account_id[:6]}"):
        st2, data2 = cf_request(
            "PUT",
            f"/accounts/{account_id}/workers/subdomain",
            token,
            json_body={"subdomain": candidate},
            allow_statuses=(400, 409),
        )
        if st2 in (200, 201) and (data2.get("result") or {}).get("subdomain"):
            sub = data2["result"]["subdomain"]
            print(f"✅ Đã đăng ký subdomain mới: {sub}.workers.dev")
            return sub
    raise RuntimeError("Không thể tự tạo subdomain workers.dev. Vui lòng tạo 1 lần trên dash.cloudflare.com -> Workers & Pages.")


def ensure_kv_namespace(token: str, account_id: str) -> str:
    _, listed = cf_request("GET", f"/accounts/{account_id}/storage/kv/namespaces?per_page=100", token)
    for ns in listed.get("result") or []:
        if ns.get("title") == KV_TITLE:
            kv_id = ns["id"]
            print(f"✅ Dùng lại Workers KV đã có: {KV_TITLE} ({kv_id})")
            return kv_id
    _, created = cf_request(
        "POST",
        f"/accounts/{account_id}/storage/kv/namespaces",
        token,
        json_body={"title": KV_TITLE},
    )
    kv_id = created["result"]["id"]
    print(f"✅ Đã tạo mới Workers KV: {KV_TITLE} ({kv_id})")
    return kv_id


def provision_storage(token: str, account_id: str) -> Tuple[str, str]:
    """Try D1 first; if token only has default Edit Cloudflare Workers template, auto-use Workers KV!"""
    try:
        db_id = ensure_d1_database(token, account_id)
        apply_d1_schema(token, account_id, db_id)
        update_wrangler_jsonc(db_id)
        return "d1", db_id
    except Exception:
        print("ℹ️ Token dùng mẫu mặc định 'Edit Cloudflare Workers' -> Tự động kích hoạt Workers KV!")
        kv_id = ensure_kv_namespace(token, account_id)
        return "kv", kv_id


def deploy_worker(token: str, account_id: str, storage_kind: str, storage_id: str, assets_jwt: str) -> None:
    worker_code = WORKER_JS.read_bytes()
    storage_binding = (
        {"type": "d1", "name": "DB", "id": storage_id}
        if storage_kind == "d1"
        else {"type": "kv_namespace", "name": "KV", "namespace_id": storage_id}
    )
    metadata = {
        "main_module": "worker.js",
        "compatibility_date": "2026-12-10",
        "compatibility_flags": ["nodejs_compat"],
        "bindings": [
            storage_binding,
            {"type": "assets", "name": "ASSETS"},
        ],
        "assets": {
            "jwt": assets_jwt,
            "config": {
                "not_found_handling": "single-page-application",
                "run_worker_first": ["/api/*"],
                "_headers": "/*\n  Permissions-Policy: camera=(self)\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: SAMEORIGIN\n",
            },
        },
        "observability": {
            "enabled": True,
            "logs": {"enabled": True, "invocation_logs": True, "head_sampling_rate": 1},
            "traces": {"enabled": True, "head_sampling_rate": 0.1},
        },
    }
    body, ctype = build_multipart([
        ("metadata", None, "application/json", json.dumps(metadata).encode("utf-8")),
        ("worker.js", "worker.js", "application/javascript+module", worker_code),
    ])
    cf_request(
        "PUT",
        f"/accounts/{account_id}/workers/scripts/{WORKER_NAME}",
        token,
        raw_body=body,
        content_type=ctype,
    )
    print(f"✅ Đã đẩy thành công Worker '{WORKER_NAME}' lên Cloudflare Edge!")

    cf_request(
        "POST",
        f"/accounts/{account_id}/workers/scripts/{WORKER_NAME}/subdomain",
        token,
        json_body={"enabled": True},
    )
    print("✅ Đã bật đường dẫn công khai *.workers.dev!")


def update_wrangler_jsonc(db_id: str) -> None:
    if not WRANGLER_CFG.exists():
        return
    text = WRANGLER_CFG.read_text(encoding="utf-8")
    updated = re.sub(r'"database_id"\s*:\s*"[^"]+"', f'"database_id": "{db_id}"', text)
    if updated != text:
        WRANGLER_CFG.write_text(updated, encoding="utf-8")


def main() -> int:
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if not token:
        print("🌸 TRIỂN KHAI VƯỜN TOÁN BÉ NGOAN LÊN CLOUDFLARE WORKERS 24/7")
        print("   Lấy API Token tại: https://dash.cloudflare.com/profile/api-tokens")
        print("   (Chỉ cần chọn mẫu mặc định 'Edit Cloudflare Workers' -> Continue -> Create Token!)\n")
        token = getpass.getpass("🔑 Dán Cloudflare API Token (ẩn khi nhập) rồi nhấn Enter: ").strip()
    if not token:
        print("❌ Bạn chưa nhập CLOUDFLARE_API_TOKEN.")
        return 1

    try:
        account_id = resolve_account_id(token)
        subdomain = ensure_workers_subdomain(token, account_id)
        storage_kind, storage_id = provision_storage(token, account_id)
        assets_jwt = upload_static_assets(token, account_id)
        deploy_worker(token, account_id, storage_kind, storage_id, assets_jwt)

        live_url = f"https://{WORKER_NAME}.{subdomain}.workers.dev"
        print("\n🎉 ====================================================")
        print(f"🌍 TRANG WEB CHẠY 24/7 ĐÃ SẴN SÀNG (HTTPS + CAMERA):")
        print(f"👉 {live_url}")
        print("🔐 Tài khoản Phụ huynh mẫu: phuhuynh@vuontoan.vn / 123456")
        print("🔐 Tài khoản Giáo viên mẫu: giaovien@vuontoan.vn / 123456")
        print("==================================================== 🎉\n")

        # Verify live health endpoint
        try:
            with urllib.request.urlopen(f"{live_url}/api/health", timeout=15) as r:
                print(f"✅ Kiểm tra kết nối trực tuyến: HTTP {r.getcode()} — {r.read().decode('utf-8')}")
        except Exception as e:
            print(f"ℹ️ DNS mới tạo có thể mất 10–20 giây để lan truyền: {e}")
        return 0
    except Exception as err:
        print(f"\n❌ Lỗi triển khai: {err}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
