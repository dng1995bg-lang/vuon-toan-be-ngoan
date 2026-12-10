"""
SQLite data layer for Vườn Toán Bé Ngoan (Toán Mầm Non 4-5 tuổi).
Zero external dependencies — uses Python 3 standard library sqlite3 & hashlib.
"""

from __future__ import annotations

import datetime
import hashlib
import hmac
import os
import secrets
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "vuontoan.db"

SESSION_TTL_DAYS = 14
PBKDF2_ITERATIONS = 180_000

ALL_STICKER_IDS = [
    "stk-apple", "stk-bunny", "stk-star", "stk-rose",
    "stk-bear", "stk-sun", "stk-butterfly", "stk-rainbow",
    "stk-cat", "stk-cupcake", "stk-rocket", "stk-owl",
    "stk-fox", "stk-frog", "stk-crown", "stk-train",
    "stk-clock", "stk-giraffe", "stk-bee", "stk-balloon",
    "stk-trophy", "stk-unicorn", "stk-castle", "stk-diamond",
]

VALID_AVATARS = {"bear", "bunny", "cat", "fox", "owl", "frog", "duck", "bee"}
VALID_CERT_THEMES = {"rose", "star", "crown", "garden"}
VALID_TOPIC_IDS = {
    "numbers", "split_merge", "thinking", "measurement", "time_daily", "patterns", "custom"
}


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def today_local_str() -> str:
    return datetime.date.today().isoformat()


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    if salt is None:
        salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt_hex, dk_hex = stored_hash.split("$")
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(dk_hex)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class Database:
    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()
        self._seed_demo_data()

    def connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA busy_timeout = 10000")
        return conn

    def _init_schema(self) -> None:
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT UNIQUE NOT NULL,
                    full_name TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'parent' CHECK(role IN ('parent', 'teacher')),
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS children (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    age INTEGER NOT NULL DEFAULT 4 CHECK(age IN (4, 5)),
                    class_name TEXT NOT NULL DEFAULT 'Lớp Chồi (4-5 tuổi)',
                    avatar TEXT NOT NULL DEFAULT 'bear',
                    stars INTEGER NOT NULL DEFAULT 0,
                    streak_days INTEGER NOT NULL DEFAULT 1,
                    last_played_date TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS game_progress (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                    topic_id TEXT NOT NULL,
                    game_id TEXT NOT NULL,
                    best_score INTEGER NOT NULL DEFAULT 0,
                    best_flowers INTEGER NOT NULL DEFAULT 0,
                    plays_count INTEGER NOT NULL DEFAULT 0,
                    total_correct INTEGER NOT NULL DEFAULT 0,
                    total_questions INTEGER NOT NULL DEFAULT 0,
                    last_played_at TEXT NOT NULL,
                    UNIQUE(child_id, game_id)
                );

                CREATE TABLE IF NOT EXISTS play_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                    topic_id TEXT NOT NULL,
                    game_id TEXT NOT NULL,
                    game_title TEXT NOT NULL,
                    score INTEGER NOT NULL,
                    total INTEGER NOT NULL,
                    flowers INTEGER NOT NULL,
                    stars_earned INTEGER NOT NULL,
                    duration_sec INTEGER NOT NULL DEFAULT 0,
                    played_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS certificates (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                    topic_id TEXT NOT NULL,
                    game_id TEXT,
                    title TEXT NOT NULL,
                    reason TEXT NOT NULL,
                    praise_note TEXT NOT NULL,
                    issuer_name TEXT NOT NULL,
                    theme TEXT NOT NULL DEFAULT 'rose',
                    flowers INTEGER NOT NULL DEFAULT 3,
                    awarded_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS unlocked_stickers (
                    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                    sticker_id TEXT NOT NULL,
                    unlocked_at TEXT NOT NULL,
                    PRIMARY KEY(child_id, sticker_id)
                );

                CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
                CREATE INDEX IF NOT EXISTS idx_children_user ON children(user_id);
                CREATE INDEX IF NOT EXISTS idx_progress_child ON game_progress(child_id);
                CREATE INDEX IF NOT EXISTS idx_history_child ON play_history(child_id, played_at DESC);
                CREATE INDEX IF NOT EXISTS idx_certs_child ON certificates(child_id, awarded_at DESC);
                """
            )

    def _seed_demo_data(self) -> None:
        with self.connect() as conn:
            existing = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            if existing > 0:
                return

            now = utc_now_iso()
            today = today_local_str()
            yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()

            # 1. Demo Parent Account
            cur = conn.execute(
                "INSERT INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                ("phuhuynh@vuontoan.vn", "Mẹ Minh Anh", "parent", hash_password("123456"), now),
            )
            parent_id = cur.lastrowid

            # Child 1: Bé Bông (4 tuổi)
            c1 = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (parent_id, "Bé Bông", 4, "Lớp Chồi 1 (4-5 tuổi)", "bunny", 68, 4, today, now),
            ).lastrowid

            # Seed sample progress for Bé Bông
            bong_progress = [
                ("numbers", "num-count-garden", 5, 3, 3, 14, 15),
                ("numbers", "num-fill-jar", 4, 2, 2, 8, 10),
                ("split_merge", "sm-share-cakes", 5, 3, 2, 9, 10),
                ("measurement", "meas-compare", 5, 3, 2, 10, 10),
                ("time_daily", "time-day-parts", 4, 2, 1, 4, 5),
                ("patterns", "pat-train", 5, 3, 1, 5, 5),
            ]
            for topic_id, game_id, best_s, best_f, plays, cor, tot in bong_progress:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c1, topic_id, game_id, best_s, best_f, plays, cor, tot, now),
                )

            bong_history = [
                ("numbers", "num-count-garden", "Đếm Quả Vườn Xanh", 5, 5, 3, 15, 72),
                ("split_merge", "sm-share-cakes", "Chia Bánh Cho Hai Bạn", 5, 5, 3, 15, 85),
                ("measurement", "meas-compare", "Thám Tử Kích Thước", 5, 5, 3, 15, 64),
                ("patterns", "pat-train", "Đoàn Tàu Quy Luật", 5, 5, 3, 15, 90),
            ]
            for topic_id, game_id, title, sc, tot, fl, st, dur in bong_history:
                conn.execute(
                    """INSERT INTO play_history
                       (child_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c1, topic_id, game_id, title, sc, tot, fl, st, dur, now),
                )

            bong_certs = [
                (
                    "numbers", "num-count-garden",
                    "Phiếu Bé Ngoan Xuất Sắc",
                    "Hoàn thành trò chơi Đếm Quả Vườn Xanh (5/5 câu đúng)",
                    "Bé Bông đếm số trong phạm vi 10 rất rõ ràng và tự tin! Cả nhà khen bé nhé!",
                    "Vườn Toán Bé Ngoan • Cô Thỏ Ngọc",
                    "rose", 3,
                ),
                (
                    "split_merge", "sm-share-cakes",
                    "Phiếu Bé Ngoan Thông Minh",
                    "Hoàn thành trò chơi Chia Bánh Cho Hai Bạn (Tách số phạm vi 5)",
                    "Bé tách nhóm đồ vật rất khéo léo và biết chia sẻ cùng bạn bè!",
                    "Vườn Toán Bé Ngoan • Thầy Gấu Nâu",
                    "star", 3,
                ),
                (
                    "patterns", "pat-train",
                    "Phiếu Bé Ngoan Siêu Tư Duy",
                    "Hoàn thành xuất sắc Đoàn Tàu Quy Luật",
                    "Bé phát hiện quy luật lặp lại cực nhanh! Chúc bé luôn chăm ngoan học giỏi!",
                    "Mẹ Minh Anh & Vườn Toán Bé Ngoan",
                    "garden", 3,
                ),
            ]
            for topic_id, game_id, title, reason, note, issuer, theme, fl in bong_certs:
                conn.execute(
                    """INSERT INTO certificates
                       (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c1, topic_id, game_id, title, reason, note, issuer, theme, fl, now),
                )

            for stk in ALL_STICKER_IDS[:7]:
                conn.execute(
                    "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                    (c1, stk, now),
                )

            # Child 2: Bé Bin (5 tuổi)
            c2 = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (parent_id, "Bé Bin", 5, "Lớp Lá 2 (4-5 tuổi)", "bear", 112, 6, yesterday, now),
            ).lastrowid

            bin_progress = [
                ("numbers", "num-count-garden", 5, 3, 2, 10, 10),
                ("numbers", "num-fill-jar", 5, 3, 2, 9, 10),
                ("numbers", "num-compare", 5, 3, 1, 5, 5),
                ("split_merge", "sm-magic-merge", 5, 3, 2, 10, 10),
                ("thinking", "think-odd-one", 5, 3, 2, 9, 10),
                ("patterns", "pat-matrix-2x2", 5, 3, 2, 10, 10),
            ]
            for topic_id, game_id, best_s, best_f, plays, cor, tot in bin_progress:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c2, topic_id, game_id, best_s, best_f, plays, cor, tot, now),
                )

            conn.execute(
                """INSERT INTO certificates
                   (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    c2, "patterns", "pat-matrix-2x2",
                    "Phiếu Bé Ngoan Vương Miện Vàng",
                    "Chinh phục Ma Trận 2×2 Kỳ Diệu với điểm tuyệt đối 5/5",
                    "Bé Bin có tư duy hàng ngang - cột dọc tuyệt vời! Xứng đáng nhận Vương Miện Toán Học!",
                    "Vườn Toán Bé Ngoan • Cú Mèo Thông Thái",
                    "crown", 3, now,
                ),
            )
            for stk in ALL_STICKER_IDS[:10]:
                conn.execute(
                    "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                    (c2, stk, now),
                )

            # 2. Demo Teacher Account
            tcur = conn.execute(
                "INSERT INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                ("giaovien@vuontoan.vn", "Cô Lan Hương", "teacher", hash_password("123456"), now),
            )
            teacher_id = tcur.lastrowid

            for name, age, cls, av, stars in [
                ("Bé Na", 4, "Lớp Chồi A", "cat", 45),
                ("Bé Tôm", 5, "Lớp Chồi A", "fox", 82),
                ("Bé Sóc", 5, "Lớp Chồi A", "owl", 60),
            ]:
                cid = conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (teacher_id, name, age, cls, av, stars, 3, today, now),
                ).lastrowid
                for stk in ALL_STICKER_IDS[:4]:
                    conn.execute(
                        "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                        (cid, stk, now),
                    )

    # ---------- Auth ----------

    def register_user(
        self,
        email: str,
        password: str,
        full_name: str,
        role: str = "parent",
        first_child_name: Optional[str] = None,
        first_child_age: int = 4,
        first_child_avatar: str = "bear",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        email_clean = (email or "").strip().lower()
        name_clean = (full_name or "").strip()
        if not email_clean or "@" not in email_clean or len(email_clean) > 120:
            return None, "Email không hợp lệ. Vui lòng nhập đúng định dạng email."
        if not name_clean or len(name_clean) < 2 or len(name_clean) > 80:
            return None, "Họ tên cần từ 2 đến 80 ký tự."
        if not password or len(password) < 6 or len(password) > 100:
            return None, "Mật khẩu cần ít nhất 6 ký tự."
        if role not in ("parent", "teacher"):
            role = "parent"
        if first_child_age not in (4, 5):
            first_child_age = 4
        if first_child_avatar not in VALID_AVATARS:
            first_child_avatar = "bear"

        now = utc_now_iso()
        try:
            with self.connect() as conn:
                cur = conn.execute(
                    "INSERT INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                    (email_clean, name_clean, role, hash_password(password), now),
                )
                user_id = cur.lastrowid

                child_name = (first_child_name or "").strip() or "Bé Yêu"
                cid = conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                       VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)""",
                    (
                        user_id,
                        child_name[:40],
                        first_child_age,
                        "Lớp Chồi (4-5 tuổi)" if first_child_age == 4 else "Lớp Lá (4-5 tuổi)",
                        first_child_avatar,
                        today_local_str(),
                        now,
                    ),
                ).lastrowid
                # Give welcome sticker
                conn.execute(
                    "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                    (cid, ALL_STICKER_IDS[0], now),
                )

                user = {
                    "id": user_id,
                    "email": email_clean,
                    "full_name": name_clean,
                    "role": role,
                    "created_at": now,
                }
                return user, None
        except sqlite3.IntegrityError:
            return None, "Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác."

    def authenticate_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        email_clean = (email or "").strip().lower()
        if not email_clean or not password:
            return None
        with self.connect() as conn:
            row = conn.execute(
                "SELECT id, email, full_name, role, password_hash, created_at FROM users WHERE email = ?",
                (email_clean,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "role": row["role"],
                "created_at": row["created_at"],
            }

    def create_session(self, user_id: int) -> str:
        raw_token = secrets.token_urlsafe(32)
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        expires = now + datetime.timedelta(days=SESSION_TTL_DAYS)
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                (hash_token(raw_token), user_id, now.isoformat(), expires.isoformat()),
            )
        return raw_token

    def get_user_by_session(self, raw_token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not raw_token:
            return None
        t_hash = hash_token(raw_token)
        now_iso = utc_now_iso()
        with self.connect() as conn:
            row = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.role, u.created_at, s.expires_at
                   FROM sessions s
                   JOIN users u ON u.id = s.user_id
                   WHERE s.token_hash = ?""",
                (t_hash,),
            ).fetchone()
            if not row:
                return None
            if row["expires_at"] < now_iso:
                conn.execute("DELETE FROM sessions WHERE token_hash = ?", (t_hash,))
                return None
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "role": row["role"],
                "created_at": row["created_at"],
            }

    def delete_session(self, raw_token: Optional[str]) -> None:
        if not raw_token:
            return
        with self.connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(raw_token),))

    # ---------- Children ----------

    def list_children(self, user_id: int) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """SELECT c.*,
                          (SELECT COUNT(*) FROM certificates cert WHERE cert.child_id = c.id) AS certificates_count,
                          (SELECT COUNT(*) FROM unlocked_stickers stk WHERE stk.child_id = c.id) AS stickers_count,
                          (SELECT COUNT(*) FROM game_progress gp WHERE gp.child_id = c.id AND gp.best_flowers >= 1) AS completed_games
                   FROM children c
                   WHERE c.user_id = ?
                   ORDER BY c.id ASC""",
                (user_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_child_owned(self, user_id: int, child_id: int) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            return dict(row) if row else None

    def create_child(
        self,
        user_id: int,
        name: str,
        age: int = 4,
        class_name: str = "Lớp Chồi (4-5 tuổi)",
        avatar: str = "bear",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        name_clean = (name or "").strip()
        if not name_clean or len(name_clean) > 40:
            return None, "Tên bé cần từ 1 đến 40 ký tự."
        if age not in (4, 5):
            age = 4
        if avatar not in VALID_AVATARS:
            avatar = "bear"
        cls_clean = (class_name or "").strip()[:50] or ("Lớp Chồi (4-5 tuổi)" if age == 4 else "Lớp Lá (4-5 tuổi)")
        now = utc_now_iso()
        with self.connect() as conn:
            count = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (user_id,)).fetchone()["c"]
            if count >= 30:
                return None, "Đã đạt giới hạn 30 hồ sơ bé cho mỗi tài khoản."
            cur = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)""",
                (user_id, name_clean, age, cls_clean, avatar, today_local_str(), now),
            )
            cid = cur.lastrowid
            conn.execute(
                "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                (cid, ALL_STICKER_IDS[0], now),
            )
            child = conn.execute("SELECT * FROM children WHERE id = ?", (cid,)).fetchone()
            return dict(child), None

    def update_child(
        self,
        user_id: int,
        child_id: int,
        name: Optional[str] = None,
        age: Optional[int] = None,
        class_name: Optional[str] = None,
        avatar: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        existing = self.get_child_owned(user_id, child_id)
        if not existing:
            return None, "Không tìm thấy hồ sơ bé."
        new_name = (name if name is not None else existing["name"]).strip()
        if not new_name or len(new_name) > 40:
            return None, "Tên bé không hợp lệ."
        new_age = age if age in (4, 5) else existing["age"]
        new_cls = (class_name if class_name is not None else existing["class_name"]).strip()[:50] or existing["class_name"]
        new_av = avatar if avatar in VALID_AVATARS else existing["avatar"]

        with self.connect() as conn:
            conn.execute(
                "UPDATE children SET name = ?, age = ?, class_name = ?, avatar = ? WHERE id = ? AND user_id = ?",
                (new_name, new_age, new_cls, new_av, child_id, user_id),
            )
            row = conn.execute("SELECT * FROM children WHERE id = ?", (child_id,)).fetchone()
            return dict(row), None

    def delete_child(self, user_id: int, child_id: int) -> Tuple[bool, Optional[str]]:
        with self.connect() as conn:
            total = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (user_id,)).fetchone()["c"]
            if total <= 1:
                return False, "Cần giữ lại ít nhất 1 hồ sơ bé trong tài khoản."
            cur = conn.execute("DELETE FROM children WHERE id = ? AND user_id = ?", (child_id, user_id))
            if cur.rowcount == 0:
                return False, "Không tìm thấy hồ sơ bé."
            return True, None

    # ---------- Child Full State & Progress ----------

    def get_child_dashboard(self, user_id: int, child_id: int) -> Optional[Dict[str, Any]]:
        child = self.get_child_owned(user_id, child_id)
        if not child:
            return None
        with self.connect() as conn:
            progress_rows = conn.execute(
                "SELECT * FROM game_progress WHERE child_id = ?",
                (child_id,),
            ).fetchall()
            history_rows = conn.execute(
                "SELECT * FROM play_history WHERE child_id = ? ORDER BY played_at DESC, id DESC LIMIT 30",
                (child_id,),
            ).fetchall()
            cert_rows = conn.execute(
                "SELECT * FROM certificates WHERE child_id = ? ORDER BY awarded_at DESC, id DESC",
                (child_id,),
            ).fetchall()
            sticker_rows = conn.execute(
                "SELECT sticker_id, unlocked_at FROM unlocked_stickers WHERE child_id = ? ORDER BY unlocked_at ASC",
                (child_id,),
            ).fetchall()

            return {
                "child": child,
                "progress": [dict(r) for r in progress_rows],
                "history": [dict(r) for r in history_rows],
                "certificates": [dict(r) for r in cert_rows],
                "stickers": [r["sticker_id"] for r in sticker_rows],
            }

    def record_game_session(
        self,
        user_id: int,
        child_id: int,
        topic_id: str,
        game_id: str,
        game_title: str,
        score: int,
        total: int,
        first_try_correct: int,
        duration_sec: int,
        issuer_name: str,
        cert_theme: Optional[str] = None,
        praise_note: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        child = self.get_child_owned(user_id, child_id)
        if not child:
            return None, "Không tìm thấy hồ sơ bé."
        if topic_id not in VALID_TOPIC_IDS:
            return None, "Chủ đề không hợp lệ."
        total = max(1, min(20, int(total)))
        score = max(0, min(total, int(score)))
        first_try_correct = max(0, min(total, int(first_try_correct)))
        duration_sec = max(0, min(3600, int(duration_sec)))

        ratio = score / total
        first_ratio = first_try_correct / total
        if score == total and first_ratio >= 0.8:
            flowers = 3
        elif ratio >= 0.8:
            flowers = 2
        elif ratio >= 0.4:
            flowers = 1
        else:
            flowers = 1  # Always encourage preschool kids for finishing!

        stars_earned = score * 3 + (5 if flowers == 3 else 2 if flowers == 2 else 1)

        now = utc_now_iso()
        today = today_local_str()
        yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()

        last_date = child.get("last_played_date")
        streak = child.get("streak_days", 1)
        if last_date == today:
            new_streak = max(1, streak)
        elif last_date == yesterday:
            new_streak = streak + 1
        else:
            new_streak = 1

        new_stars = child["stars"] + stars_earned

        theme_map = {
            "numbers": "rose",
            "split_merge": "star",
            "thinking": "crown",
            "measurement": "garden",
            "time_daily": "star",
            "patterns": "crown",
        }
        chosen_theme = cert_theme if cert_theme in VALID_CERT_THEMES else theme_map.get(topic_id, "rose")

        cert_title = (
            "Phiếu Bé Ngoan Xuất Sắc"
            if flowers == 3
            else "Phiếu Bé Ngoan Chăm Chỉ"
            if flowers == 2
            else "Phiếu Bé Ngoan Cố Gắng"
        )
        default_praise = (
            f"{child['name']} hoàn thành xuất sắc trò chơi {game_title}! Bé thật thông minh và tập trung!"
            if flowers == 3
            else f"{child['name']} làm bài rất chăm chỉ ở trò chơi {game_title}! Cố gắng thêm chút nữa nhé!"
        )
        final_praise = (praise_note or default_praise).strip()[:240]

        with self.connect() as conn:
            conn.execute(
                "UPDATE children SET stars = ?, streak_days = ?, last_played_date = ? WHERE id = ?",
                (new_stars, new_streak, today, child_id),
            )

            existing_prog = conn.execute(
                "SELECT * FROM game_progress WHERE child_id = ? AND game_id = ?",
                (child_id, game_id),
            ).fetchone()
            if existing_prog:
                conn.execute(
                    """UPDATE game_progress
                       SET best_score = MAX(best_score, ?),
                           best_flowers = MAX(best_flowers, ?),
                           plays_count = plays_count + 1,
                           total_correct = total_correct + ?,
                           total_questions = total_questions + ?,
                           last_played_at = ?
                       WHERE id = ?""",
                    (score, flowers, score, total, now, existing_prog["id"]),
                )
            else:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)""",
                    (child_id, topic_id, game_id, score, flowers, score, total, now),
                )

            conn.execute(
                """INSERT INTO play_history
                   (child_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (child_id, topic_id, game_id, game_title[:80], score, total, flowers, stars_earned, duration_sec, now),
            )

            # Award Phiếu Bé Ngoan whenever child gets >= 60% (3/5 or more)
            certificate = None
            if ratio >= 0.6:
                cur = conn.execute(
                    """INSERT INTO certificates
                       (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        child_id,
                        topic_id,
                        game_id,
                        cert_title,
                        f"Hoàn thành trò chơi {game_title} ({score}/{total} câu đúng)",
                        final_praise,
                        (issuer_name or "Vườn Toán Bé Ngoan")[:80],
                        chosen_theme,
                        flowers,
                        now,
                    ),
                )
                cert_row = conn.execute("SELECT * FROM certificates WHERE id = ?", (cur.lastrowid,)).fetchone()
                certificate = dict(cert_row)

            # Unlock next sticker if stars crossed threshold or on 3-flower run
            owned_rows = conn.execute(
                "SELECT sticker_id FROM unlocked_stickers WHERE child_id = ?",
                (child_id,),
            ).fetchall()
            owned_set = {r["sticker_id"] for r in owned_rows}
            target_stickers = min(len(ALL_STICKER_IDS), 1 + new_stars // 12)
            newly_unlocked: List[str] = []
            for stk_id in ALL_STICKER_IDS:
                if len(owned_set) >= target_stickers and (flowers < 3 or len(newly_unlocked) >= 1):
                    break
                if stk_id not in owned_set:
                    conn.execute(
                        "INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                        (child_id, stk_id, now),
                    )
                    owned_set.add(stk_id)
                    newly_unlocked.append(stk_id)
                    if len(owned_set) >= target_stickers and len(newly_unlocked) >= 1:
                        break

        return {
            "stars_earned": stars_earned,
            "total_stars": new_stars,
            "flowers": flowers,
            "streak_days": new_streak,
            "certificate": certificate,
            "newly_unlocked_stickers": newly_unlocked,
        }, None

    def create_custom_certificate(
        self,
        user_id: int,
        child_id: int,
        title: str,
        reason: str,
        praise_note: str,
        issuer_name: str,
        theme: str = "rose",
        flowers: int = 3,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        child = self.get_child_owned(user_id, child_id)
        if not child:
            return None, "Không tìm thấy hồ sơ bé."
        title_c = (title or "Phiếu Bé Ngoan Đặc Biệt").strip()[:80]
        reason_c = (reason or "Bé chăm ngoan, lễ phép và ham học toán").strip()[:160]
        note_c = (praise_note or f"Khen tặng {child['name']} luôn chăm ngoan, học giỏi!").strip()[:240]
        issuer_c = (issuer_name or "Phụ huynh / Giáo viên").strip()[:80]
        theme_c = theme if theme in VALID_CERT_THEMES else "rose"
        fl_c = max(1, min(3, int(flowers)))
        now = utc_now_iso()

        with self.connect() as conn:
            cur = conn.execute(
                """INSERT INTO certificates
                   (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                   VALUES (?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?)""",
                (child_id, title_c, reason_c, note_c, issuer_c, theme_c, fl_c, now),
            )
            # Also reward 10 bonus stars!
            conn.execute("UPDATE children SET stars = stars + 10 WHERE id = ?", (child_id,))
            row = conn.execute("SELECT * FROM certificates WHERE id = ?", (cur.lastrowid,)).fetchone()
            return dict(row), None

    def update_certificate_note(
        self,
        user_id: int,
        cert_id: int,
        praise_note: str,
        issuer_name: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        note_c = (praise_note or "").strip()[:240]
        if not note_c:
            return None, "Lời khen không được để trống."
        with self.connect() as conn:
            row = conn.execute(
                """SELECT cert.* FROM certificates cert
                   JOIN children c ON c.id = cert.child_id
                   WHERE cert.id = ? AND c.user_id = ?""",
                (cert_id, user_id),
            ).fetchone()
            if not row:
                return None, "Không tìm thấy Phiếu Bé Ngoan."
            new_issuer = (issuer_name.strip()[:80] if issuer_name and issuer_name.strip() else row["issuer_name"])
            conn.execute(
                "UPDATE certificates SET praise_note = ?, issuer_name = ? WHERE id = ?",
                (note_c, new_issuer, cert_id),
            )
            updated = conn.execute("SELECT * FROM certificates WHERE id = ?", (cert_id,)).fetchone()
            return dict(updated), None
