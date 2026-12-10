#!/usr/bin/env python3
"""
Vườn Toán Bé Ngoan — HTTP & REST API Server.
Runs with zero third-party packages using Python 3 stdlib ThreadingHTTPServer.
"""

from __future__ import annotations

import http.cookies
import http.server
import json
import mimetypes
import os
import re
import socketserver
import sys
import urllib.parse
from pathlib import Path
from typing import Any, Dict, Optional

from db import Database

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
SESSION_COOKIE = "vtbn_session"
MAX_BODY_BYTES = 128 * 1024

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


class AppHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address, RequestHandlerClass, db: Database):
        self.db = db
        super().__init__(server_address, RequestHandlerClass)


class RequestHandler(http.server.BaseHTTPRequestHandler):
    server_version = "VuonToanBeNgoan/2.0"

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("QUIET_LOGS") == "1":
            return
        sys.stdout.write(f"[VTBN] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()

    # ---------- Helpers ----------

    def _get_session_token(self) -> Optional[str]:
        raw_cookie = self.headers.get("Cookie", "")
        if not raw_cookie:
            return None
        jar = http.cookies.SimpleCookie()
        try:
            jar.load(raw_cookie)
        except Exception:
            return None
        morsel = jar.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def _current_user(self) -> Optional[Dict[str, Any]]:
        return self.server.db.get_user_by_session(self._get_session_token())

    def _read_json(self) -> Tuple_or_err:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None, "Content-Length không hợp lệ."
        if length < 0 or length > MAX_BODY_BYTES:
            return None, "Dữ liệu gửi lên vượt quá giới hạn."
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                return None, "Payload phải là JSON object."
            return data, None
        except Exception:
            return None, "Định dạng JSON không hợp lệ."

    def _send_json(
        self,
        payload: Dict[str, Any],
        status: int = 200,
        set_cookie: Optional[str] = None,
        clear_cookie: bool = False,
    ) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if set_cookie:
            cookie_val = f"{SESSION_COOKIE}={set_cookie}; Path=/; HttpOnly; SameSite=Lax; Max-Age={14 * 86400}"
            self.send_header("Set-Cookie", cookie_val)
        elif clear_cookie:
            self.send_header(
                "Set-Cookie",
                f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
            )
        self.end_headers()
        self.wfile.write(body)

    def _serve_static(self, rel_path: str) -> None:
        clean = rel_path.lstrip("/")
        if not clean:
            clean = "index.html"
        target = (STATIC_DIR / clean).resolve()
        try:
            target.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self.send_error(403, "Forbidden")
            return

        if not target.exists() or not target.is_file():
            # SPA fallback for non-API routes without file extension
            if "." not in Path(clean).name:
                target = STATIC_DIR / "index.html"
            else:
                self.send_error(404, "Not Found")
                return

        content_type, _ = mimetypes.guess_type(str(target))
        if not content_type:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/javascript", "image/svg+xml"):
            content_type += "; charset=utf-8"

        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    # ---------- HTTP Verbs ----------

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json({"ok": True, "app": "Vườn Toán Bé Ngoan", "version": "2.0"})
            return

        if path == "/api/auth/me":
            user = self._current_user()
            if not user:
                self._send_json({"authenticated": False, "user": None, "children": []})
                return
            children = self.server.db.list_children(user["id"])
            self._send_json({"authenticated": True, "user": user, "children": children})
            return

        if path == "/api/children":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            self._send_json({"children": self.server.db.list_children(user["id"])})
            return

        m = re.fullmatch(r"/api/children/(\d+)/dashboard", path)
        if m:
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            data = self.server.db.get_child_dashboard(user["id"], int(m.group(1)))
            if not data:
                self._send_json({"error": "Không tìm thấy hồ sơ bé."}, status=404)
                return
            self._send_json(data)
            return

        if path.startswith("/api/"):
            self._send_json({"error": "API endpoint không tồn tại."}, status=404)
            return

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if path == "/api/auth/register":
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            user, rerr = self.server.db.register_user(
                email=body.get("email", ""),
                password=body.get("password", ""),
                full_name=body.get("full_name", ""),
                role=body.get("role", "parent"),
                first_child_name=body.get("child_name"),
                first_child_age=int(body.get("child_age", 4) or 4),
                first_child_avatar=body.get("child_avatar", "bear"),
            )
            if rerr or not user:
                self._send_json({"error": rerr or "Không thể đăng ký."}, status=400)
                return
            token = self.server.db.create_session(user["id"])
            children = self.server.db.list_children(user["id"])
            self._send_json({"user": user, "children": children}, status=201, set_cookie=token)
            return

        if path == "/api/auth/login":
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            user = self.server.db.authenticate_user(body.get("email", ""), body.get("password", ""))
            if not user:
                self._send_json({"error": "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."}, status=401)
                return
            token = self.server.db.create_session(user["id"])
            children = self.server.db.list_children(user["id"])
            self._send_json({"user": user, "children": children}, status=200, set_cookie=token)
            return

        if path == "/api/auth/logout":
            self.server.db.delete_session(self._get_session_token())
            self._send_json({"ok": True}, status=200, clear_cookie=True)
            return

        if path == "/api/children":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            try:
                age = int(body.get("age", 4))
            except (TypeError, ValueError):
                age = 4
            child, cerr = self.server.db.create_child(
                user_id=user["id"],
                name=body.get("name", ""),
                age=age,
                class_name=body.get("class_name", ""),
                avatar=body.get("avatar", "bear"),
            )
            if cerr or not child:
                self._send_json({"error": cerr or "Không thể tạo hồ sơ bé."}, status=400)
                return
            self._send_json({"child": child, "children": self.server.db.list_children(user["id"])}, status=201)
            return

        m_sess = re.fullmatch(r"/api/children/(\d+)/sessions", path)
        if m_sess:
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            try:
                result, serr = self.server.db.record_game_session(
                    user_id=user["id"],
                    child_id=int(m_sess.group(1)),
                    topic_id=str(body.get("topic_id", "")),
                    game_id=str(body.get("game_id", "")),
                    game_title=str(body.get("game_title", "Trò chơi toán vui")),
                    score=int(body.get("score", 0)),
                    total=int(body.get("total", 5)),
                    first_try_correct=int(body.get("first_try_correct", body.get("score", 0))),
                    duration_sec=int(body.get("duration_sec", 0)),
                    issuer_name=str(body.get("issuer_name") or f"Vườn Toán Bé Ngoan • {user['full_name']}"),
                    cert_theme=body.get("cert_theme"),
                    praise_note=body.get("praise_note"),
                )
            except (TypeError, ValueError):
                self._send_json({"error": "Tham số kết quả không hợp lệ."}, status=400)
                return
            if serr or not result:
                self._send_json({"error": serr or "Không thể lưu kết quả."}, status=400)
                return
            self._send_json(result, status=201)
            return

        m_cert = re.fullmatch(r"/api/children/(\d+)/certificates", path)
        if m_cert:
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            try:
                flowers = int(body.get("flowers", 3))
            except (TypeError, ValueError):
                flowers = 3
            cert, cerr = self.server.db.create_custom_certificate(
                user_id=user["id"],
                child_id=int(m_cert.group(1)),
                title=str(body.get("title", "")),
                reason=str(body.get("reason", "")),
                praise_note=str(body.get("praise_note", "")),
                issuer_name=str(body.get("issuer_name") or user["full_name"]),
                theme=str(body.get("theme", "rose")),
                flowers=flowers,
            )
            if cerr or not cert:
                self._send_json({"error": cerr or "Không thể tạo phiếu bé ngoan."}, status=400)
                return
            self._send_json({"certificate": cert}, status=201)
            return

        self._send_json({"error": "API endpoint không tồn tại."}, status=404)

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        user = self._current_user()
        if not user:
            self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
            return

        m_child = re.fullmatch(r"/api/children/(\d+)", path)
        if m_child:
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            age_val = body.get("age")
            if age_val is not None:
                try:
                    age_val = int(age_val)
                except (TypeError, ValueError):
                    age_val = None
            child, uerr = self.server.db.update_child(
                user_id=user["id"],
                child_id=int(m_child.group(1)),
                name=body.get("name"),
                age=age_val,
                class_name=body.get("class_name"),
                avatar=body.get("avatar"),
            )
            if uerr or not child:
                self._send_json({"error": uerr or "Không thể cập nhật hồ sơ bé."}, status=400)
                return
            self._send_json({"child": child, "children": self.server.db.list_children(user["id"])})
            return

        m_cert = re.fullmatch(r"/api/certificates/(\d+)", path)
        if m_cert:
            body, err = self._read_json()
            if err:
                self._send_json({"error": err}, status=400)
                return
            cert, uerr = self.server.db.update_certificate_note(
                user_id=user["id"],
                cert_id=int(m_cert.group(1)),
                praise_note=str(body.get("praise_note", "")),
                issuer_name=body.get("issuer_name"),
            )
            if uerr or not cert:
                self._send_json({"error": uerr or "Không thể cập nhật lời khen."}, status=400)
                return
            self._send_json({"certificate": cert})
            return

        self._send_json({"error": "API endpoint không tồn tại."}, status=404)

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        user = self._current_user()
        if not user:
            self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
            return

        m_child = re.fullmatch(r"/api/children/(\d+)", path)
        if m_child:
            ok, derr = self.server.db.delete_child(user["id"], int(m_child.group(1)))
            if not ok:
                self._send_json({"error": derr or "Không thể xóa hồ sơ bé."}, status=400)
                return
            self._send_json({"ok": True, "children": self.server.db.list_children(user["id"])})
            return

        self._send_json({"error": "API endpoint không tồn tại."}, status=404)


Tuple_or_err = tuple  # typing alias for Python 3.9 compatibility


def run_server(host: str = "127.0.0.1", port: int = 8088, db_path: Optional[Path] = None) -> None:
    db = Database(db_path=db_path)
    server = AppHTTPServer((host, port), RequestHandler, db=db)
    print(f"🌸 Vườn Toán Bé Ngoan đang chạy tại: http://{host}:{port}")
    print("   Nhấn Ctrl+C để dừng máy chủ.")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nĐã dừng máy chủ Vườn Toán Bé Ngoan.")
    finally:
        server.server_close()


if __name__ == "__main__":
    host_env = os.environ.get("HOST", "127.0.0.1")
    port_env = int(os.environ.get("PORT", "8088"))
    run_server(host=host_env, port=port_env)
