#!/usr/bin/env python3
"""
Official Vbee AIVoice TTS Integration & Local MP3 Cache for Vườn Toán Bé Ngoan.

Supports the 3 Vietnamese neural voice personas requested by the user:
  1. ngoc_huyen — Giải trí · HN - Ngọc Huyền (Nữ Hà Nội vui tươi — Cô Trang)
  2. minh_quan  — Bình luận · HN - Minh Quân (Nam Hà Nội ấm áp, rành mạch)
  3. tuong_vy   — Podcast · SG - Tường Vy (Nữ Sài Gòn dịu dàng, truyền cảm)

Uses ONLY Vbee's official documented developer API:
  - GET  https://vbee.vn/api/public/v1/voices
  - POST https://vbee.vn/api/v1/tts
  - GET  https://vbee.vn/api/v1/tts/{request_id}

Credentials (VBEE_APP_ID + VBEE_TOKEN) are supplied by the user's own Vbee Studio
account (via env vars or saved locally with chmod 0600 inside gitignored data/).
Synthesized MP3 clips are cached in data/tts_cache/ so repeated prompts/praises
play instantly with zero additional API quota cost.
"""

from __future__ import annotations

import hashlib
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

VBEE_API_BASE = "https://vbee.vn/api"
MAX_TEXT_CHARS = 320
MAX_AUDIO_BYTES = 2 * 1024 * 1024
MAX_CACHE_FILES = 400
ALLOWED_AUDIO_HOST_SUFFIXES = (".vbee.vn", ".vbee.ai", ".amazonaws.com", ".googleapis.com")

VOICE_PROFILES: Dict[str, Dict[str, Any]] = {
    "ngoc_huyen": {
        "id": "ngoc_huyen",
        "category": "Giải trí",
        "name": "HN - Ngọc Huyền",
        "subtitle": "Nữ Hà Nội • Tươi vui, dịu dàng (Cô Trang)",
        "gender": "female",
        "region": "north",
        "default_code": "hn_female_ngochuyen_full_48k-fhg",
        "match_keywords": ("ngochuyen", "ngọc huyền", "ngoc huyen"),
    },
    "minh_quan": {
        "id": "minh_quan",
        "category": "Bình luận",
        "name": "HN - Minh Quân",
        "subtitle": "Nam Hà Nội • Ấm áp, rõ ràng, truyền cảm",
        "gender": "male",
        "region": "north",
        "default_code": "hn_male_minhquan_news_48k-fhg",
        "match_keywords": ("minhquan", "minh quân", "minh quan"),
    },
    "tuong_vy": {
        "id": "tuong_vy",
        "category": "Podcast",
        "name": "SG - Tường Vy",
        "subtitle": "Nữ Sài Gòn • Nhẹ nhàng, gần gũi, kể chuyện",
        "gender": "female",
        "region": "south",
        "default_code": "sg_female_tuongvy_call_44k-fhg",
        "match_keywords": ("tuongvy", "tường vy", "tuong vy"),
    },
}


def _is_safe_audio_url(url: str) -> bool:
    try:
        parsed = urllib.parse.urlsplit(url)
    except Exception:
        return False
    if parsed.scheme != "https":
        return False
    host = (parsed.hostname or "").lower()
    if not host:
        return False
    return any(host == s.lstrip(".") or host.endswith(s) for s in ALLOWED_AUDIO_HOST_SUFFIXES)


class VbeeTTSService:
    def __init__(self, data_dir: Path):
        self.data_dir = Path(data_dir)
        self.config_path = self.data_dir / "vbee_config.json"
        self.cache_dir = self.data_dir / "tts_cache"
        self._lock = threading.Lock()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def _load_config(self) -> Dict[str, Any]:
        env_app = os.environ.get("VBEE_APP_ID", "").strip()
        env_tok = os.environ.get("VBEE_TOKEN", "").strip()
        cfg: Dict[str, Any] = {}
        if self.config_path.exists():
            try:
                cfg = json.loads(self.config_path.read_text(encoding="utf-8"))
                if not isinstance(cfg, dict):
                    cfg = {}
            except Exception:
                cfg = {}
        app_id = env_app or str(cfg.get("app_id") or "").strip()
        token = env_tok or str(cfg.get("token") or "").strip()
        voice_codes = dict(cfg.get("voice_codes") or {})
        return {
            "app_id": app_id,
            "token": token,
            "voice_codes": voice_codes,
            "source": "env" if (env_app and env_tok) else ("file" if (app_id and token) else "none"),
        }

    def _save_config(self, app_id: str, token: str, voice_codes: Dict[str, str]) -> None:
        payload = {
            "app_id": app_id,
            "token": token,
            "voice_codes": voice_codes,
            "updated_at": int(time.time()),
        }
        tmp = self.config_path.with_suffix(".tmp")
        fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
        except Exception:
            try:
                tmp.unlink(missing_ok=True)
            except Exception:
                pass
            raise
        os.replace(tmp, self.config_path)
        try:
            os.chmod(self.config_path, 0o600)
        except Exception:
            pass

    def clear_config(self) -> None:
        with self._lock:
            try:
                self.config_path.unlink(missing_ok=True)
            except Exception:
                pass

    def get_status(self) -> Dict[str, Any]:
        cfg = self._load_config()
        connected = bool(cfg["app_id"] and cfg["token"])
        profiles = []
        for pid, meta in VOICE_PROFILES.items():
            resolved = cfg["voice_codes"].get(pid) or meta["default_code"]
            profiles.append({
                "id": pid,
                "category": meta["category"],
                "name": meta["name"],
                "subtitle": meta["subtitle"],
                "gender": meta["gender"],
                "region": meta["region"],
                "voice_code": resolved,
            })
        return {
            "connected": connected,
            "source": cfg["source"],
            "app_id_masked": (cfg["app_id"][:6] + "…" + cfg["app_id"][-4:]) if len(cfg["app_id"]) > 12 else ("***" if cfg["app_id"] else ""),
            "profiles": profiles,
        }

    def _vbee_json_req(self, method: str, path: str, token: str, body: Optional[Dict[str, Any]] = None, timeout: float = 12.0) -> Dict[str, Any]:
        url = f"{VBEE_API_BASE}{path}"
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
        }
        data = None
        if body is not None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read(512 * 1024).decode("utf-8", errors="replace")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            raw = e.read(16 * 1024).decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw)
                msg = parsed.get("error_message") or parsed.get("message") or raw[:200]
            except Exception:
                msg = raw[:200]
            raise RuntimeError(f"Vbee API HTTP {e.code}: {msg}")
        except Exception as e:
            raise RuntimeError(f"Không kết nối được Vbee API: {e}")

    def discover_and_configure(self, app_id: str, token: str, custom_codes: Optional[Dict[str, str]] = None) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        app_id = app_id.strip()
        token = token.strip()
        if not app_id or len(app_id) > 120:
            return None, "App ID Vbee không hợp lệ."
        if not token or len(token) < 20 or len(token) > 2000:
            return None, "Access Token Vbee không hợp lệ."

        # Verify token & auto-discover exact official voice_codes for Ngọc Huyền, Minh Quân, Tường Vy
        try:
            voices_res = self._vbee_json_req("GET", "/public/v1/voices?language_code=vi-VN&limit=200", token, timeout=10.0)
        except RuntimeError as e:
            return None, f"Xác thực Vbee thất bại: {e}"

        raw_list = []
        if isinstance(voices_res.get("result"), dict):
            raw_list = voices_res["result"].get("voices") or voices_res["result"].get("items") or []
        elif isinstance(voices_res.get("result"), list):
            raw_list = voices_res["result"]
        elif isinstance(voices_res.get("voices"), list):
            raw_list = voices_res["voices"]

        resolved: Dict[str, str] = {}
        for pid, meta in VOICE_PROFILES.items():
            # Allow optional explicit override if user copied a specific voice_code from Vbee Studio
            if custom_codes and isinstance(custom_codes.get(pid), str) and custom_codes[pid].strip():
                resolved[pid] = custom_codes[pid].strip()[:120]
                continue
            matched_code = None
            for v in raw_list:
                if not isinstance(v, dict):
                    continue
                code = str(v.get("code") or v.get("voice_code") or "").strip()
                name = str(v.get("name") or "").strip().lower()
                hay = f"{code.lower()} {name}"
                if code and any(kw in hay for kw in meta["match_keywords"]):
                    matched_code = code
                    # Prefer 48k / full / non-deprecated variants if multiple exist
                    if "48k" in code.lower() or "full" in code.lower():
                        break
            resolved[pid] = matched_code or meta["default_code"]

        with self._lock:
            self._save_config(app_id, token, resolved)
        return self.get_status(), None

    def _prune_cache_if_needed(self) -> None:
        try:
            files = sorted(self.cache_dir.glob("*.mp3"), key=lambda p: p.stat().st_mtime)
            if len(files) > MAX_CACHE_FILES:
                for old in files[: len(files) - MAX_CACHE_FILES + 40]:
                    old.unlink(missing_ok=True)
        except Exception:
            pass

    def synthesize(self, text: str, profile_id: str = "ngoc_huyen", speed_rate: float = 0.95) -> Tuple[Optional[bytes], Optional[str]]:
        cfg = self._load_config()
        if not cfg["app_id"] or not cfg["token"]:
            return None, "Chưa kết nối tài khoản Vbee API."

        clean = " ".join(text.strip().split())[:MAX_TEXT_CHARS]
        if not clean:
            return None, "Văn bản đọc không được để trống."

        pid = profile_id if profile_id in VOICE_PROFILES else "ngoc_huyen"
        voice_code = cfg["voice_codes"].get(pid) or VOICE_PROFILES[pid]["default_code"]
        speed = max(0.75, min(1.15, round(float(speed_rate), 2)))

        cache_key = hashlib.sha256(f"{voice_code}|{speed:.2f}|{clean}".encode("utf-8")).hexdigest()
        cache_file = self.cache_dir / f"{cache_key}.mp3"
        if cache_file.exists() and cache_file.stat().st_size > 256:
            return cache_file.read_bytes(), None

        payload = {
            "app_id": cfg["app_id"],
            "input_text": clean,
            "voice_code": voice_code,
            "audio_type": "mp3",
            "bitrate": 128,
            "speed_rate": speed,
            "response_type": "indirect",
            "callback_url": "https://vbee.vn/callback",
        }
        try:
            res = self._vbee_json_req("POST", "/v1/tts", cfg["token"], body=payload, timeout=10.0)
        except RuntimeError as e:
            return None, str(e)

        result = res.get("result") if isinstance(res.get("result"), dict) else {}
        audio_link = result.get("audio_link")
        req_id = result.get("request_id")

        # Poll official GET /api/v1/tts/{request_id} briefly until audio_link is ready
        deadline = time.monotonic() + 7.5
        while not audio_link and req_id and time.monotonic() < deadline:
            time.sleep(0.35)
            try:
                poll = self._vbee_json_req("GET", f"/v1/tts/{urllib.parse.quote(str(req_id))}", cfg["token"], timeout=6.0)
            except RuntimeError as e:
                return None, str(e)
            p_res = poll.get("result") if isinstance(poll.get("result"), dict) else {}
            status = str(p_res.get("status") or "").upper()
            audio_link = p_res.get("audio_link")
            if status in ("FAILURE", "FAILED", "ERROR"):
                return None, "Vbee không thể tạo âm thanh cho câu này."
            if audio_link:
                break

        if not audio_link or not isinstance(audio_link, str) or not _is_safe_audio_url(audio_link):
            return None, "Hết thời gian chờ file âm thanh từ Vbee."

        try:
            req = urllib.request.Request(audio_link, headers={"User-Agent": "VuonToanBeNgoan/3.0"})
            with urllib.request.urlopen(req, timeout=10.0) as resp:
                mp3_bytes = resp.read(MAX_AUDIO_BYTES + 1)
                if len(mp3_bytes) > MAX_AUDIO_BYTES or len(mp3_bytes) < 256:
                    return None, "File âm thanh trả về không hợp lệ."
        except Exception as e:
            return None, f"Không tải được audio từ Vbee CDN: {e}"

        try:
            tmp = cache_file.with_suffix(".tmp")
            tmp.write_bytes(mp3_bytes)
            os.replace(tmp, cache_file)
            self._prune_cache_if_needed()
        except Exception:
            pass

        return mp3_bytes, None
