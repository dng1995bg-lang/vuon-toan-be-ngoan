#!/usr/bin/env python3
"""
Zero-dependency GitHub repo creator & pusher for 1-click Render.com Blueprint deployment.
Reads GITHUB_TOKEN from env (or prompt), creates/reuses repo 'vuon-toan-be-ngoan',
pushes clean branch 'main' via temporary GIT_ASKPASS (never stores token in git config),
and prints the exact 1-click Render.com Blueprint deploy link!
"""

from __future__ import annotations

import getpass
import json
import os
import shutil
import stat
import subprocess
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_NAME = os.environ.get("GH_REPO_NAME", "vuon-toan-be-ngoan")
GH_API = "https://api.github.com"


def gh_req(
    method: str,
    path: str,
    token: str,
    body: Optional[Dict[str, Any]] = None,
    allow_statuses: Tuple[int, ...] = (),
) -> Tuple[int, Dict[str, Any]]:
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "VuonToanBeNgoan-Deployer/1.0",
    }
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{GH_API}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.getcode(), json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"message": raw[:300]}
        if e.code in allow_statuses:
            return e.code, parsed
        raise RuntimeError(f"GitHub API {method} {path} -> HTTP {e.code}: {parsed.get('message') or parsed}")


def main() -> int:
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if not token:
        token = getpass.getpass("🔑 Dán GitHub Personal Access Token (ghp_... hoặc github_pat_...) rồi nhấn Enter: ").strip()
    if not token:
        print("❌ Chưa có GITHUB_TOKEN.")
        return 1

    try:
        _, user = gh_req("GET", "/user", token)
        login = user.get("login")
        if not login:
            raise RuntimeError("Không xác thực được tài khoản GitHub.")
        print(f"✅ Tài khoản GitHub: {login}")

        st, repo = gh_req(
            "POST",
            "/user/repos",
            token,
            body={
                "name": REPO_NAME,
                "description": "Vườn Toán Bé Ngoan — 30 trò chơi toán mầm non 4-5 tuổi (Camera nghiêng đầu + 6 giọng AI tiếng Việt)",
                "private": False,
                "auto_init": False,
            },
            allow_statuses=(422,),
        )
        repo_url = f"https://github.com/{login}/{REPO_NAME}"
        if st == 422:
            print(f"✅ Dùng lại kho GitHub đã có: {repo_url}")
        else:
            print(f"✅ Đã tạo mới kho GitHub công khai: {repo_url}")

        tmp_dir = Path(tempfile.mkdtemp(prefix="vtbn_gh_"))
        askpass = tmp_dir / "_askpass.sh"
        try:
            askpass.write_text(
                "#!/bin/sh\n"
                'case "$1" in\n'
                '  *Username*) printf "%s\\n" "$VTBN_GH_USER" ;;\n'
                '  *) printf "%s\\n" "$VTBN_GH_TOK" ;;\n'
                "esac\n",
                encoding="utf-8",
            )
            os.chmod(askpass, stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)
            env = os.environ.copy()
            env["GIT_ASKPASS"] = str(askpass)
            env["GIT_TERMINAL_PROMPT"] = "0"
            env["VTBN_GH_USER"] = login
            env["VTBN_GH_TOK"] = token

            proc = subprocess.run(
                ["git", "push", "--force", f"{repo_url}.git", "HEAD:refs/heads/main"],
                cwd=str(BASE_DIR),
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                timeout=90,
            )
            if proc.returncode != 0:
                err_txt = (proc.stderr or proc.stdout).replace(token, "***")
                raise RuntimeError(f"git push thất bại: {err_txt[:400]}")
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

        render_link = f"https://render.com/deploy?repo={repo_url}"
        print("\n🎉 ====================================================")
        print(f"✅ Đã đẩy toàn bộ mã nguồn lên GitHub: {repo_url}")
        print("🚀 MỞ LINK NÀY ĐỂ BẤM 1 NÚT TRIỂN KHAI LÊN RENDER.COM MIỄN PHÍ 24/7:")
        print(f"👉 {render_link}")
        print("==================================================== 🎉\n")
        return 0
    except Exception as err:
        print(f"❌ Lỗi: {err}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
