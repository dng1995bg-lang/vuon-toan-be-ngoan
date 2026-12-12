"""
SQLite data layer for Vườn Toán Bé Ngoan (Toán Mầm Non 4-5 tuổi).
Hardened with BEGIN IMMEDIATE transactions, atomic star updates, canonical game/topic validation,
play_id idempotency, and zero external dependencies.
"""

from __future__ import annotations

import datetime
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "vuontoan.db"
GAMES_CATALOG_PATH = BASE_DIR / "static" / "data" / "games_catalog.json"

SESSION_TTL_DAYS = 14
PBKDF2_ITERATIONS = 180_000
MAX_SQLITE_INT = (1 << 63) - 1
VALID_AGES = (2, 3, 4, 5, 6)

ALL_STICKER_IDS = [
    "stk-apple", "stk-bunny", "stk-star", "stk-rose",
    "stk-bear", "stk-sun", "stk-butterfly", "stk-rainbow",
    "stk-cat", "stk-cupcake", "stk-rocket", "stk-owl",
    "stk-fox", "stk-frog", "stk-crown", "stk-train",
    "stk-clock", "stk-giraffe", "stk-bee", "stk-balloon",
    "stk-trophy", "stk-unicorn", "stk-castle", "stk-diamond",
]

VALID_AVATARS = {
    "bear", "bunny", "cat", "fox", "owl", "frog", "duck", "bee",
    "hero-flash", "hero-ice", "hero-astro", "hero-eco",
    "capybara", "cloud-bunny", "astro-cat", "dino", "unicorn", "robot",
}
VALID_CERT_THEMES = {"rose", "star", "crown", "garden"}

CROCKFORD_ALPHA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
ORDER_CODE_RE = re.compile(r"\bCTK[2-9A-HJ-NP-Z]{6}\b", re.IGNORECASE)

PAYMENT_PLANS: Dict[str, Dict[str, Any]] = {
    "monthly": {
        "id": "monthly",
        "name": "Gói 1 Tháng",
        "subtitle": "Mở khóa trọn bộ 128 trò chơi & 6 giọng AI trong 30 ngày",
        "amount": 99000,
        "price_label": "99.000đ",
        "period_label": "/ tháng",
        "days": 30,
        "badge": "Linh hoạt",
    },
    "yearly": {
        "id": "yearly",
        "name": "Gói 1 Năm",
        "subtitle": "Tiết kiệm 66% — chỉ ~33.000đ/tháng học trọn năm",
        "amount": 399000,
        "price_label": "399.000đ",
        "period_label": "/ năm",
        "days": 365,
        "badge": "Phổ biến nhất",
        "popular": True,
    },
    "lifetime": {
        "id": "lifetime",
        "name": "Gói Vĩnh Viễn (VIP)",
        "subtitle": "Thanh toán 1 lần — bé học trọn đời + miễn phí mọi bản cập nhật",
        "amount": 999000,
        "price_label": "999.000đ",
        "period_label": "trọn đời",
        "days": None,
        "badge": "VIP Trọn Đời",
    },
}


def get_bank_config() -> Dict[str, str]:
    return {
        "bank_bin": os.environ.get("VIETQR_BANK_BIN", "970418"),
        "bank_short": os.environ.get("VIETQR_BANK_SHORT", "BIDV"),
        "bank_name": os.environ.get("VIETQR_BANK_NAME", "BIDV - CN Kinh Bắc"),
        "account_no": os.environ.get("VIETQR_ACCOUNT_NO", "2562236522"),
        "account_name": os.environ.get("VIETQR_ACCOUNT_NAME", "THAN VAN DUNG"),
        "zalo_phone": os.environ.get("OWNER_ZALO_PHONE", "0355346135"),
        "zalo_url": f"https://zalo.me/{os.environ.get('OWNER_ZALO_PHONE', '0355346135')}",
        "static_qr_url": "/images/vietqr-bidv.jpg",
    }


def build_vietqr_url(amount: int, code: str) -> str:
    b = get_bank_config()
    params = urllib.parse.urlencode(
        {
            "amount": str(int(amount)),
            "addInfo": code,
            "accountName": b["account_name"],
        }
    )
    return f"https://img.vietqr.io/image/{b['bank_bin']}-{b['account_no']}-compact2.png?{params}"


def _load_catalog_validation() -> Tuple[Dict[str, set], Dict[str, str]]:
    games_map: Dict[str, set] = {}
    theme_map: Dict[str, str] = {}
    if GAMES_CATALOG_PATH.exists():
        try:
            raw = json.loads(GAMES_CATALOG_PATH.read_text(encoding="utf-8"))
            for w in raw.get("worlds", []):
                wid = w.get("id")
                if wid:
                    games_map.setdefault(wid, set())
                    theme_map[wid] = w.get("theme", "rose")
            for g in raw.get("games", []):
                tid = g.get("topicId")
                gid = g.get("id")
                if tid and gid:
                    games_map.setdefault(tid, set()).add(gid)
        except Exception:
            pass
    if not games_map:
        games_map = {
            "numbers": {"num-count-garden", "num-fill-jar", "num-compare", "num-find-group", "num-more-less-one"},
            "split_merge": {"sm-share-cakes", "sm-magic-merge", "sm-number-house", "sm-five-fingers", "sm-hidden-box"},
            "thinking": {"think-odd-one", "think-sort-baskets", "think-clue-detective", "think-shadow-match", "think-logic-pair"},
            "measurement": {"meas-compare", "meas-order", "meas-blocks", "meas-heavy-light", "meas-full-empty"},
            "time_daily": {"time-day-parts", "time-sequence", "time-clock-week", "time-day-night", "time-week-seasons"},
            "patterns": {"pat-train", "pat-color-chain", "pat-matrix-2x2", "pat-matrix-3x3", "pat-symmetry"},
        }
    return games_map, theme_map


VALID_GAMES_BY_TOPIC, WORLD_THEME_MAP = _load_catalog_validation()
VALID_TOPIC_IDS = set(VALID_GAMES_BY_TOPIC.keys()) | {"custom"}


def default_class_for_age(age: int) -> str:
    if age <= 2:
        return "Lớp Nhà Trẻ (2-3 tuổi)"
    if age == 3:
        return "Lớp Mầm (3-4 tuổi)"
    if age == 4:
        return "Lớp Chồi (4-5 tuổi)"
    return "Lớp Lá (5 tuổi)"


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def today_local_str() -> str:
    return datetime.date.today().isoformat()


def clean_str(val: Any, max_len: int = 200) -> str:
    if not isinstance(val, str):
        return ""
    # Strip ASCII control characters except space/newline
    cleaned = "".join(ch for ch in val if ch >= " " or ch == "\n").strip()
    return cleaned[:max_len]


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
    def __init__(self, db_path: Optional[Path] = None, seed_demo: Optional[bool] = None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.seed_demo = (
            seed_demo
            if seed_demo is not None
            else os.environ.get("SEED_DEMO_ACCOUNTS", "0") == "1"
        )
        self._init_schema()
        self._ensure_admin_account()
        if self.seed_demo:
            self._seed_demo_data()

    def connect(self, immediate: bool = False) -> sqlite3.Connection:
        conn = sqlite3.connect(
            str(self.db_path),
            timeout=15.0,
            isolation_level=None if immediate else "",
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA busy_timeout = 10000")
        return conn

    def _init_schema(self) -> None:
        conn = self.connect()
        try:
            with conn:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        email TEXT UNIQUE NOT NULL,
                        full_name TEXT NOT NULL,
                        phone TEXT NOT NULL DEFAULT '',
                        role TEXT NOT NULL DEFAULT 'parent' CHECK(role IN ('admin', 'parent', 'teacher')),
                        approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
                        access_expires_at TEXT,
                        approved_by INTEGER,
                        approved_at TEXT,
                        admin_note TEXT NOT NULL DEFAULT '',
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
                        age INTEGER NOT NULL DEFAULT 4 CHECK(age BETWEEN 2 AND 6),
                        class_name TEXT NOT NULL DEFAULT 'Lớp Chồi (4-5 tuổi)',
                        avatar TEXT NOT NULL DEFAULT 'capybara',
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
                        play_id TEXT,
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
                        play_id TEXT,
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

                    CREATE TABLE IF NOT EXISTS site_settings (
                        key TEXT PRIMARY KEY,
                        value TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS checkout_tokens (
                        token_hash TEXT PRIMARY KEY,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        expires_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS payment_orders (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        plan TEXT NOT NULL CHECK(plan IN ('monthly', 'yearly', 'lifetime')),
                        amount INTEGER NOT NULL,
                        code TEXT UNIQUE NOT NULL,
                        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'reported', 'paid', 'rejected', 'expired')),
                        payer_note TEXT NOT NULL DEFAULT '',
                        admin_note TEXT NOT NULL DEFAULT '',
                        reported_at TEXT,
                        paid_at TEXT,
                        approved_by INTEGER,
                        provider_txn_id TEXT UNIQUE,
                        grant_until TEXT,
                        created_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS site_media (
                        slot TEXT PRIMARY KEY,
                        mime TEXT NOT NULL,
                        data BLOB NOT NULL,
                        sha256 TEXT NOT NULL,
                        size INTEGER NOT NULL,
                        updated_by INTEGER,
                        updated_at TEXT NOT NULL
                    );

                    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
                    CREATE INDEX IF NOT EXISTS idx_children_user ON children(user_id);
                    CREATE INDEX IF NOT EXISTS idx_progress_child ON game_progress(child_id);
                    CREATE INDEX IF NOT EXISTS idx_history_child ON play_history(child_id, played_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_certs_child ON certificates(child_id, awarded_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_orders_user ON payment_orders(user_id, created_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_orders_status ON payment_orders(status, created_at DESC);
                    """
                )
                # Lightweight migration for existing databases missing play_id columns
                ph_cols = {r["name"] for r in conn.execute("PRAGMA table_info(play_history)").fetchall()}
                if "play_id" not in ph_cols:
                    conn.execute("ALTER TABLE play_history ADD COLUMN play_id TEXT")
                cert_cols = {r["name"] for r in conn.execute("PRAGMA table_info(certificates)").fetchall()}
                if "play_id" not in cert_cols:
                    conn.execute("ALTER TABLE certificates ADD COLUMN play_id TEXT")
                conn.execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS idx_history_child_play ON play_history(child_id, play_id) WHERE play_id IS NOT NULL"
                )
            # Safe atomic schema upgrade for v3 -> v4 (users approval/admin role & children age 2..6 CHECK)
            u_cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            c_sql_row = conn.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='children'").fetchone()
            c_sql = (c_sql_row["sql"] if c_sql_row else "") or ""
            if "approval_status" not in u_cols or "IN (4, 5)" in c_sql:
                conn.execute("PRAGMA foreign_keys = OFF")
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    if "approval_status" not in u_cols:
                        conn.execute("DROP TABLE IF EXISTS users_v4")
                        conn.execute(
                            """CREATE TABLE users_v4 (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                email TEXT UNIQUE NOT NULL,
                                full_name TEXT NOT NULL,
                                phone TEXT NOT NULL DEFAULT '',
                                role TEXT NOT NULL DEFAULT 'parent' CHECK(role IN ('admin', 'parent', 'teacher')),
                                approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
                                access_expires_at TEXT,
                                approved_by INTEGER,
                                approved_at TEXT,
                                admin_note TEXT NOT NULL DEFAULT '',
                                password_hash TEXT NOT NULL,
                                created_at TEXT NOT NULL
                            )"""
                        )
                        conn.execute(
                            """INSERT INTO users_v4 (id, email, full_name, phone, role, approval_status, password_hash, created_at)
                               SELECT id, email, full_name, '', role, 'approved', password_hash, created_at FROM users"""
                        )
                        conn.execute("DROP TABLE users")
                        conn.execute("ALTER TABLE users_v4 RENAME TO users")
                    if "IN (4, 5)" in c_sql:
                        conn.execute("DROP TABLE IF EXISTS children_v4")
                        conn.execute(
                            """CREATE TABLE children_v4 (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                                name TEXT NOT NULL,
                                age INTEGER NOT NULL DEFAULT 4 CHECK(age BETWEEN 2 AND 6),
                                class_name TEXT NOT NULL DEFAULT 'Lớp Chồi (4-5 tuổi)',
                                avatar TEXT NOT NULL DEFAULT 'capybara',
                                stars INTEGER NOT NULL DEFAULT 0,
                                streak_days INTEGER NOT NULL DEFAULT 1,
                                last_played_date TEXT,
                                created_at TEXT NOT NULL
                            )"""
                        )
                        conn.execute(
                            """INSERT INTO children_v4 (id, user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                               SELECT id, user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at FROM children"""
                        )
                        conn.execute("DROP TABLE children")
                        conn.execute("ALTER TABLE children_v4 RENAME TO children")
                        conn.execute("CREATE INDEX IF NOT EXISTS idx_children_user ON children(user_id)")
                    conn.execute("COMMIT")
                except Exception:
                    conn.execute("ROLLBACK")
                    raise
                finally:
                    conn.execute("PRAGMA foreign_keys = ON")

            # Disable legacy seeded demo accounts in production when SEED_DEMO_ACCOUNTS is off
            if not self.seed_demo:
                with conn:
                    demo_rows = conn.execute(
                        "SELECT id FROM users WHERE email IN ('phuhuynh@vuontoan.vn', 'giaovien@vuontoan.vn') AND role != 'admin'"
                    ).fetchall()
                    for dr in demo_rows:
                        conn.execute(
                            "UPDATE users SET approval_status = 'suspended', admin_note = 'Legacy demo disabled' WHERE id = ?",
                            (dr["id"],),
                        )
                        conn.execute("DELETE FROM sessions WHERE user_id = ?", (dr["id"],))
        finally:
            conn.close()

    def _ensure_admin_account(self) -> None:
        """Always ensure the Cô Trang Kids admin account exists and syncs ADMIN_PASSWORD env when configured."""
        admin_email = clean_str(os.environ.get("ADMIN_EMAIL", "admin@cotrangkids.vn"), 120).lower()
        env_pw = os.environ.get("ADMIN_PASSWORD")
        admin_pw = env_pw if env_pw else "CoTrang@2026"
        admin_name = clean_str(os.environ.get("ADMIN_NAME", "Cô Trang (Quản trị)"), 80)
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT id, role, password_hash FROM users WHERE email = ?", (admin_email,)).fetchone()
            if row:
                if env_pw and not verify_password(env_pw, row["password_hash"]):
                    conn.execute(
                        "UPDATE users SET role = 'admin', approval_status = 'approved', access_expires_at = NULL, password_hash = ? WHERE id = ?",
                        (hash_password(env_pw), row["id"]),
                    )
                    conn.execute("DELETE FROM sessions WHERE user_id = ?", (row["id"],))
                else:
                    conn.execute(
                        "UPDATE users SET role = 'admin', approval_status = 'approved', access_expires_at = NULL WHERE id = ?",
                        (row["id"],),
                    )
            else:
                cur = conn.execute(
                    """INSERT INTO users (email, full_name, phone, role, approval_status, access_expires_at, approved_at, password_hash, created_at)
                       VALUES (?, ?, '', 'admin', 'approved', NULL, ?, ?, ?)""",
                    (admin_email, admin_name, now, hash_password(admin_pw), now),
                )
                aid = cur.lastrowid
                cid = conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                       VALUES (?, ?, ?, ?, ?, 80, 5, ?, ?)""",
                    (aid, "Bé Bông", 4, "Lớp Chồi (4-5 tuổi)", "cloud-bunny", today_local_str(), now),
                ).lastrowid
                for stk in ALL_STICKER_IDS[:6]:
                    conn.execute(
                        "INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                        (cid, stk, now),
                    )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def _seed_demo_data(self) -> None:
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute("SELECT COUNT(*) AS c FROM users WHERE email = 'phuhuynh@vuontoan.vn'").fetchone()["c"]
            if existing > 0:
                conn.execute("COMMIT")
                return

            now = utc_now_iso()
            today = today_local_str()
            yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()

            # 1. Demo Parent Account (only when SEED_DEMO_ACCOUNTS=1 / unit tests)
            cur = conn.execute(
                "INSERT INTO users (email, full_name, role, approval_status, approved_at, password_hash, created_at) VALUES (?, ?, ?, 'approved', ?, ?, ?)",
                ("phuhuynh@vuontoan.vn", "Mẹ Minh Anh", "parent", now, hash_password("123456"), now),
            )
            parent_id = cur.lastrowid

            # Child 1: Bé Bông (4 tuổi)
            c1 = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (parent_id, "Bé Bông", 4, "Lớp Chồi 1 (4-5 tuổi)", "bunny", 68, 4, today, now),
            ).lastrowid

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
                ("numbers", "num-count-garden", "Đếm Quả Vườn Xanh", 5, 5, 3, 20, 72),
                ("split_merge", "sm-share-cakes", "Chia Bánh Cho Hai Bạn", 5, 5, 3, 20, 85),
                ("measurement", "meas-compare", "Thám Tử Kích Thước", 5, 5, 3, 20, 64),
                ("patterns", "pat-train", "Đoàn Tàu Quy Luật", 5, 5, 3, 20, 90),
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
                    "Hoàn thành trò chơi Đếm Quả Vườn Xanh (5/5 ngay lần đầu)",
                    "Bé Bông đếm số trong phạm vi 10 rất rõ ràng và tự tin! Cả nhà khen bé nhé!",
                    "Cô Trang • Vườn Toán Bé Ngoan",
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
                "INSERT INTO users (email, full_name, role, approval_status, approved_at, password_hash, created_at) VALUES (?, ?, ?, 'approved', ?, ?, ?)",
                ("giaovien@vuontoan.vn", "Cô Trang", "teacher", now, hash_password("123456"), now),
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
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Auth ----------

    def register_user(
        self,
        email: Any,
        password: Any,
        full_name: Any,
        role: Any = "parent",
        first_child_name: Any = None,
        first_child_age: int = 4,
        first_child_avatar: Any = "capybara",
        phone: Any = "",
        auto_approve: bool = False,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        email_clean = clean_str(email, 120).lower()
        name_clean = clean_str(full_name, 80)
        phone_clean = clean_str(phone, 30)
        if not email_clean or "@" not in email_clean or "." not in email_clean.split("@")[-1]:
            return None, "Email không hợp lệ. Vui lòng nhập đúng định dạng email."
        if len(name_clean) < 2:
            return None, "Họ tên cần từ 2 đến 80 ký tự."
        if not isinstance(password, str) or len(password) < 6 or len(password) > 100:
            return None, "Mật khẩu cần từ 6 đến 100 ký tự."
        if role not in ("parent", "teacher"):
            role = "parent"
        if first_child_age not in VALID_AGES:
            first_child_age = 4
        if first_child_avatar not in VALID_AVATARS:
            first_child_avatar = "capybara"

        child_name = clean_str(first_child_name, 40) or "Bé Yêu"
        now = utc_now_iso()
        status_val = "approved" if auto_approve else "pending"
        approved_at = now if auto_approve else None
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                """INSERT INTO users (email, full_name, phone, role, approval_status, approved_at, password_hash, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (email_clean, name_clean, phone_clean, role, status_val, approved_at, hash_password(password), now),
            )
            user_id = cur.lastrowid

            cid = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)""",
                (
                    user_id,
                    child_name,
                    first_child_age,
                    default_class_for_age(first_child_age),
                    first_child_avatar,
                    today_local_str(),
                    now,
                ),
            ).lastrowid
            conn.execute(
                "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                (cid, ALL_STICKER_IDS[0], now),
            )
            conn.execute("COMMIT")
            return {
                "id": user_id,
                "email": email_clean,
                "full_name": name_clean,
                "phone": phone_clean,
                "role": role,
                "approval_status": status_val,
                "access_expires_at": None,
                "created_at": now,
            }, None
        except sqlite3.IntegrityError:
            conn.execute("ROLLBACK")
            return None, "Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác."
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def authenticate_user_detailed(
        self, email: Any, password: Any
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
        email_clean = clean_str(email, 120).lower()
        if not email_clean or not isinstance(password, str) or not password or len(password) > 100:
            return None, "invalid", "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT id, email, full_name, phone, role, approval_status, access_expires_at, password_hash, created_at
                   FROM users WHERE email = ?""",
                (email_clean,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None, "invalid", "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
            if row["role"] != "admin":
                st = row["approval_status"]
                if st == "pending":
                    return None, "pending", "Tài khoản của bạn đang chờ Cô Trang duyệt. Vui lòng chờ quản trị viên kích hoạt nhé!"
                if st in ("rejected", "suspended"):
                    return None, "suspended", "Tài khoản này đang tạm khóa. Vui lòng liên hệ Cô Trang Kids để được hỗ trợ."
                exp = row["access_expires_at"]
                if exp and exp < utc_now_iso():
                    exp_date = exp[:10]
                    return None, "expired", f"Thời hạn học của tài khoản đã hết ({exp_date}). Vui lòng liên hệ Cô Trang Kids để gia hạn!"
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "phone": row["phone"],
                "role": row["role"],
                "approval_status": row["approval_status"],
                "access_expires_at": row["access_expires_at"],
                "created_at": row["created_at"],
            }, None, None
        finally:
            conn.close()

    def authenticate_user(self, email: Any, password: Any) -> Optional[Dict[str, Any]]:
        user, _, _ = self.authenticate_user_detailed(email, password)
        return user

    def create_session(self, user_id: int) -> str:
        raw_token = secrets.token_urlsafe(32)
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        expires = now + datetime.timedelta(days=SESSION_TTL_DAYS)
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now.isoformat(),))
                conn.execute(
                    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                    (hash_token(raw_token), user_id, now.isoformat(), expires.isoformat()),
                )
        finally:
            conn.close()
        return raw_token

    def get_user_by_session(self, raw_token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not raw_token or len(raw_token) > 128:
            return None
        t_hash = hash_token(raw_token)
        now_iso = utc_now_iso()
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status, u.access_expires_at, u.created_at, s.expires_at
                   FROM sessions s
                   JOIN users u ON u.id = s.user_id
                   WHERE s.token_hash = ?""",
                (t_hash,),
            ).fetchone()
            if not row:
                return None
            expired_account = (
                row["role"] != "admin"
                and (
                    row["approval_status"] != "approved"
                    or (row["access_expires_at"] is not None and row["access_expires_at"] < now_iso)
                )
            )
            if row["expires_at"] < now_iso or expired_account:
                with conn:
                    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (t_hash,))
                return None
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "phone": row["phone"],
                "role": row["role"],
                "approval_status": row["approval_status"],
                "access_expires_at": row["access_expires_at"],
                "created_at": row["created_at"],
            }
        finally:
            conn.close()

    # ---------- Admin Approval & Access Duration Management ----------

    def admin_list_users(self) -> Dict[str, Any]:
        now_iso = utc_now_iso()
        conn = self.connect()
        try:
            rows = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status,
                          u.access_expires_at, u.approved_at, u.admin_note, u.created_at,
                          (SELECT GROUP_CONCAT(c.name || ' (' || c.age || 't)', ', ') FROM children c WHERE c.user_id = u.id) AS children_summary,
                          (SELECT COUNT(*) FROM children c WHERE c.user_id = u.id) AS children_count
                   FROM users u
                   ORDER BY
                     CASE WHEN u.approval_status = 'pending' THEN 0
                          WHEN u.role = 'admin' THEN 3
                          ELSE 1 END ASC,
                     u.created_at DESC"""
            ).fetchall()
            users = []
            stats = {"pending": 0, "active": 0, "expired": 0, "suspended": 0, "total": 0}
            for r in rows:
                d = dict(r)
                is_expired = bool(
                    d["role"] != "admin"
                    and d["approval_status"] == "approved"
                    and d["access_expires_at"]
                    and d["access_expires_at"] < now_iso
                )
                d["is_expired"] = is_expired
                if d["role"] != "admin":
                    stats["total"] += 1
                    if d["approval_status"] == "pending":
                        stats["pending"] += 1
                    elif d["approval_status"] in ("suspended", "rejected"):
                        stats["suspended"] += 1
                    elif is_expired:
                        stats["expired"] += 1
                    else:
                        stats["active"] += 1
                users.append(d)
            return {"stats": stats, "users": users}
        finally:
            conn.close()

    def admin_update_user_access(
        self,
        admin_id: int,
        target_user_id: int,
        action: str,
        plan: Optional[str] = None,
        custom_days: Optional[int] = None,
        custom_date: Optional[str] = None,
        note: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if action not in ("approve", "extend", "suspend", "reject"):
            return None, "Hành động quản trị không hợp lệ."

        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        plan_days = {"7d": 7, "1m": 30, "3m": 90, "6m": 180, "1y": 365}

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy tài khoản người dùng."
            if target["role"] == "admin":
                conn.execute("ROLLBACK")
                return None, "Không thể thay đổi trạng thái của tài khoản Quản trị viên."

            note_clean = clean_str(note, 200) if note is not None else target["admin_note"]

            if action in ("suspend", "reject"):
                new_status = "suspended" if action == "suspend" else "rejected"
                conn.execute(
                    "UPDATE users SET approval_status = ?, admin_note = ? WHERE id = ?",
                    (new_status, note_clean, target_user_id),
                )
                conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_user_id,))
            else:
                # approve or extend
                base_dt = now_dt
                if action == "extend" and target["access_expires_at"] and target["access_expires_at"] > now_iso:
                    try:
                        base_dt = datetime.datetime.fromisoformat(target["access_expires_at"])
                        if base_dt.tzinfo is None:
                            base_dt = base_dt.replace(tzinfo=datetime.timezone.utc)
                    except Exception:
                        base_dt = now_dt

                new_exp: Optional[str] = None
                if plan == "unlimited":
                    new_exp = None
                elif plan == "custom_date":
                    if not custom_date:
                        conn.execute("ROLLBACK")
                        return None, "Vui lòng chọn ngày hết hạn hợp lệ (YYYY-MM-DD)."
                    try:
                        d_obj = datetime.date.fromisoformat(clean_str(custom_date, 20)[:10])
                        exp_dt = datetime.datetime(d_obj.year, d_obj.month, d_obj.day, 23, 59, 59, tzinfo=datetime.timezone.utc)
                        if exp_dt <= now_dt:
                            conn.execute("ROLLBACK")
                            return None, "Ngày hết hạn phải lớn hơn ngày hôm nay."
                        new_exp = exp_dt.isoformat()
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Định dạng ngày hết hạn không hợp lệ (YYYY-MM-DD)."
                elif plan == "custom_days":
                    if custom_days is None:
                        conn.execute("ROLLBACK")
                        return None, "Vui lòng nhập số ngày gia hạn hợp lệ (1–3650)."
                    days_n = int(custom_days)
                    if days_n < 1 or days_n > 3650:
                        conn.execute("ROLLBACK")
                        return None, "Số ngày gia hạn phải từ 1 đến 3650 ngày."
                    new_exp = (base_dt + datetime.timedelta(days=days_n)).isoformat()
                else:
                    days_n = plan_days.get(plan or "1m", 30)
                    new_exp = (base_dt + datetime.timedelta(days=days_n)).isoformat()

                conn.execute(
                    """UPDATE users
                       SET approval_status = 'approved',
                           access_expires_at = ?,
                           approved_by = ?,
                           approved_at = ?,
                           admin_note = ?
                       WHERE id = ?""",
                    (new_exp, admin_id, now_iso, note_clean, target_user_id),
                )

            updated = conn.execute(
                "SELECT id, email, full_name, phone, role, approval_status, access_expires_at, approved_at, admin_note, created_at FROM users WHERE id = ?",
                (target_user_id,),
            ).fetchone()
            conn.execute("COMMIT")
            return dict(updated), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_delete_user(self, admin_id: int, target_user_id: int) -> Tuple[bool, Optional[str]]:
        if admin_id == target_user_id:
            return False, "Không thể tự xóa tài khoản quản trị đang đăng nhập."
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT id, role FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return False, "Không tìm thấy tài khoản."
            if target["role"] == "admin":
                conn.execute("ROLLBACK")
                return False, "Không thể xóa tài khoản quản trị viên."
            conn.execute("DELETE FROM users WHERE id = ?", (target_user_id,))
            conn.execute("COMMIT")
            return True, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def delete_session(self, raw_token: Optional[str]) -> None:
        if not raw_token:
            return
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(raw_token),))
        finally:
            conn.close()

    # ---------- Children ----------

    def list_children(self, user_id: int) -> List[Dict[str, Any]]:
        conn = self.connect()
        try:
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
        finally:
            conn.close()

    def create_child(
        self,
        user_id: int,
        name: Any,
        age: int = 4,
        class_name: Any = "",
        avatar: Any = "bear",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        name_clean = clean_str(name, 40)
        if not name_clean:
            return None, "Tên bé cần từ 1 đến 40 ký tự."
        if age not in VALID_AGES:
            age = 4
        if avatar not in VALID_AVATARS:
            avatar = "capybara"
        cls_clean = clean_str(class_name, 50) or default_class_for_age(age)
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            count = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (user_id,)).fetchone()["c"]
            if count >= 30:
                conn.execute("ROLLBACK")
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
            conn.execute("COMMIT")
            return dict(child), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def update_child(
        self,
        user_id: int,
        child_id: int,
        name: Any = None,
        age: Optional[int] = None,
        class_name: Any = None,
        avatar: Any = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        updates: List[str] = []
        params: List[Any] = []

        if name is not None:
            name_clean = clean_str(name, 40)
            if not name_clean:
                return None, "Tên bé không hợp lệ."
            updates.append("name = ?")
            params.append(name_clean)
        if age is not None:
            if age not in VALID_AGES:
                return None, "Độ tuổi bé phải từ 2 đến 6 tuổi."
            updates.append("age = ?")
            params.append(age)
        if class_name is not None:
            cls_clean = clean_str(class_name, 50)
            if cls_clean:
                updates.append("class_name = ?")
                params.append(cls_clean)
        if avatar is not None:
            if avatar not in VALID_AVATARS:
                return None, "Nhân vật đại diện không hợp lệ."
            updates.append("avatar = ?")
            params.append(avatar)

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not existing:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."
            if updates:
                params.extend([child_id, user_id])
                conn.execute(
                    f"UPDATE children SET {', '.join(updates)} WHERE id = ? AND user_id = ?",
                    params,
                )
            row = conn.execute("SELECT * FROM children WHERE id = ? AND user_id = ?", (child_id, user_id)).fetchone()
            conn.execute("COMMIT")
            return (dict(row), None) if row else (None, "Không tìm thấy hồ sơ bé.")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def delete_child(self, user_id: int, child_id: int) -> Tuple[bool, Optional[str]]:
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            total = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (user_id,)).fetchone()["c"]
            if total <= 1:
                conn.execute("ROLLBACK")
                return False, "Cần giữ lại ít nhất 1 hồ sơ bé trong tài khoản."
            cur = conn.execute("DELETE FROM children WHERE id = ? AND user_id = ?", (child_id, user_id))
            if cur.rowcount == 0:
                conn.execute("ROLLBACK")
                return False, "Không tìm thấy hồ sơ bé."
            conn.execute("COMMIT")
            return True, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Child Full State & Progress ----------

    def get_child_dashboard(self, user_id: int, child_id: int) -> Optional[Dict[str, Any]]:
        conn = self.connect()
        try:
            child_row = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not child_row:
                return None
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
                "child": dict(child_row),
                "progress": [dict(r) for r in progress_rows],
                "history": [dict(r) for r in history_rows],
                "certificates": [dict(r) for r in cert_rows],
                "stickers": [r["sticker_id"] for r in sticker_rows],
            }
        finally:
            conn.close()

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
        play_id: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if topic_id not in VALID_GAMES_BY_TOPIC:
            return None, "Chủ đề không hợp lệ."
        if game_id not in VALID_GAMES_BY_TOPIC[topic_id]:
            return None, "Mã trò chơi không khớp với chủ đề."

        total = max(1, min(20, int(total)))
        score = max(0, min(total, int(score)))
        first_try_correct = max(0, min(score, int(first_try_correct)))
        duration_sec = max(0, min(3600, int(duration_sec)))
        play_id_clean = clean_str(play_id, 64) if play_id else None

        # True mastery accuracy is based on first-try correct answers; preschoolers always get >= 1 flower for completing!
        first_ratio = first_try_correct / total
        if score == total and first_ratio >= 0.8:
            flowers = 3
        elif score >= total * 0.8 and first_ratio >= 0.6:
            flowers = 2
        else:
            flowers = 1

        stars_earned = first_try_correct * 3 + (score - first_try_correct) + (5 if flowers == 3 else 2 if flowers == 2 else 1)

        now = utc_now_iso()
        today = today_local_str()
        yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()

        chosen_theme = cert_theme if cert_theme in VALID_CERT_THEMES else WORLD_THEME_MAP.get(topic_id, "rose")
        title_clean = clean_str(game_title, 80) or "Trò chơi Cô Trang Kids"
        issuer_clean = clean_str(issuer_name, 80) or "Cô Trang • Cô Trang Kids"

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            child = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not child:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."

            # Idempotency check for network retries / double submits
            if play_id_clean:
                dup = conn.execute(
                    "SELECT * FROM play_history WHERE child_id = ? AND play_id = ?",
                    (child_id, play_id_clean),
                ).fetchone()
                if dup:
                    dup_cert = conn.execute(
                        "SELECT * FROM certificates WHERE child_id = ? AND play_id = ? ORDER BY id DESC LIMIT 1",
                        (child_id, play_id_clean),
                    ).fetchone()
                    conn.execute("COMMIT")
                    return {
                        "stars_earned": dup["stars_earned"],
                        "total_stars": child["stars"],
                        "flowers": dup["flowers"],
                        "streak_days": child["streak_days"],
                        "certificate": dict(dup_cert) if dup_cert else None,
                        "newly_unlocked_stickers": [],
                        "deduplicated": True,
                    }, None

            last_date = child["last_played_date"]
            streak = child["streak_days"] or 1
            if last_date == today:
                new_streak = max(1, streak)
            elif last_date == yesterday:
                new_streak = streak + 1
            else:
                new_streak = 1

            conn.execute(
                "UPDATE children SET stars = stars + ?, streak_days = ?, last_played_date = ? WHERE id = ?",
                (stars_earned, new_streak, today, child_id),
            )
            new_stars = conn.execute("SELECT stars FROM children WHERE id = ?", (child_id,)).fetchone()["stars"]

            # Store true first-try accuracy into game_progress so parent analytics are honest and informative
            existing_prog = conn.execute(
                "SELECT * FROM game_progress WHERE child_id = ? AND game_id = ?",
                (child_id, game_id),
            ).fetchone()
            if existing_prog:
                conn.execute(
                    """UPDATE game_progress
                       SET topic_id = ?,
                           best_score = MAX(best_score, ?),
                           best_flowers = MAX(best_flowers, ?),
                           plays_count = plays_count + 1,
                           total_correct = total_correct + ?,
                           total_questions = total_questions + ?,
                           last_played_at = ?
                       WHERE id = ?""",
                    (topic_id, first_try_correct, flowers, first_try_correct, total, now, existing_prog["id"]),
                )
            else:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)""",
                    (child_id, topic_id, game_id, first_try_correct, flowers, first_try_correct, total, now),
                )

            conn.execute(
                """INSERT INTO play_history
                   (child_id, play_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (child_id, play_id_clean, topic_id, game_id, title_clean, first_try_correct, total, flowers, stars_earned, duration_sec, now),
            )

            cert_title = (
                "Phiếu Bé Ngoan Xuất Sắc"
                if flowers == 3
                else "Phiếu Bé Ngoan Chăm Chỉ"
                if flowers == 2
                else "Phiếu Bé Ngoan Cố Gắng"
            )
            default_praise = (
                f"{child['name']} hoàn thành xuất sắc trò chơi {title_clean}! Bé thật thông minh và tập trung!"
                if flowers == 3
                else f"{child['name']} làm bài rất chăm chỉ ở trò chơi {title_clean}! Cố gắng thêm chút nữa nhé!"
            )
            final_praise = clean_str(praise_note, 240) or default_praise

            certificate = None
            if score >= total * 0.6:
                cur = conn.execute(
                    """INSERT INTO certificates
                       (child_id, play_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        child_id,
                        play_id_clean,
                        topic_id,
                        game_id,
                        cert_title,
                        f"Hoàn thành {title_clean} ({first_try_correct}/{total} câu đúng ngay lần đầu)",
                        final_praise,
                        issuer_clean,
                        chosen_theme,
                        flowers,
                        now,
                    ),
                )
                cert_row = conn.execute("SELECT * FROM certificates WHERE id = ?", (cur.lastrowid,)).fetchone()
                certificate = dict(cert_row)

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

            conn.execute("COMMIT")
            return {
                "stars_earned": stars_earned,
                "total_stars": new_stars,
                "flowers": flowers,
                "streak_days": new_streak,
                "certificate": certificate,
                "newly_unlocked_stickers": newly_unlocked,
            }, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def create_custom_certificate(
        self,
        user_id: int,
        child_id: int,
        title: Any,
        reason: Any,
        praise_note: Any,
        issuer_name: Any,
        theme: Any = "rose",
        flowers: int = 3,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        title_c = clean_str(title, 80) or "Phiếu Bé Ngoan Đặc Biệt"
        reason_c = clean_str(reason, 160) or "Bé chăm ngoan, lễ phép và ham học toán"
        issuer_c = clean_str(issuer_name, 80) or "Phụ huynh / Giáo viên"
        theme_c = theme if theme in VALID_CERT_THEMES else "rose"
        fl_c = max(1, min(3, int(flowers)))
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            child = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not child:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."
            note_c = clean_str(praise_note, 240) or f"Khen tặng {child['name']} luôn chăm ngoan, học giỏi!"
            cur = conn.execute(
                """INSERT INTO certificates
                   (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                   VALUES (?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?)""",
                (child_id, title_c, reason_c, note_c, issuer_c, theme_c, fl_c, now),
            )
            conn.execute("UPDATE children SET stars = stars + 10 WHERE id = ?", (child_id,))
            row = conn.execute("SELECT * FROM certificates WHERE id = ?", (cur.lastrowid,)).fetchone()
            conn.execute("COMMIT")
            return dict(row), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def update_certificate_note(
        self,
        user_id: int,
        cert_id: int,
        praise_note: Any,
        issuer_name: Any = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        note_c = clean_str(praise_note, 240)
        if not note_c:
            return None, "Lời khen không được để trống."
        issuer_c = clean_str(issuer_name, 80) if issuer_name is not None else ""

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                """SELECT cert.* FROM certificates cert
                   JOIN children c ON c.id = cert.child_id
                   WHERE cert.id = ? AND c.user_id = ?""",
                (cert_id, user_id),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy Phiếu Bé Ngoan."
            if issuer_c:
                conn.execute(
                    "UPDATE certificates SET praise_note = ?, issuer_name = ? WHERE id = ?",
                    (note_c, issuer_c, cert_id),
                )
            else:
                conn.execute(
                    "UPDATE certificates SET praise_note = ? WHERE id = ?",
                    (note_c, cert_id),
                )
            updated = conn.execute("SELECT * FROM certificates WHERE id = ?", (cert_id,)).fetchone()
            conn.execute("COMMIT")
            return (dict(updated), None) if updated else (None, "Không tìm thấy Phiếu Bé Ngoan.")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Site Settings, Checkout Tokens & Payment Orders (VietQR + Zalo + SePay/Casso) ----------

    def get_setting(self, key: str, default: str = "") -> str:
        conn = self.connect()
        try:
            row = conn.execute("SELECT value FROM site_settings WHERE key = ?", (key,)).fetchone()
            return row["value"] if row else default
        finally:
            conn.close()

    def set_setting(self, key: str, value: str) -> None:
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
                   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
                (key, value, now),
            )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def get_payment_mode(self) -> str:
        val = self.get_setting("payment_mode", "strict")
        return val if val in ("strict", "instant24h") else "strict"

    def create_checkout_token(self, user_id: int) -> str:
        raw = secrets.token_urlsafe(24)
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        exp = (now + datetime.timedelta(hours=2)).isoformat()
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM checkout_tokens WHERE expires_at < ?", (now.isoformat(),))
                conn.execute(
                    "INSERT INTO checkout_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                    (hash_token(raw), user_id, exp),
                )
        finally:
            conn.close()
        return raw

    def get_user_by_checkout_token(self, raw_token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not raw_token or len(raw_token) > 128:
            return None
        now_iso = utc_now_iso()
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status, u.access_expires_at, ct.expires_at
                   FROM checkout_tokens ct
                   JOIN users u ON u.id = ct.user_id
                   WHERE ct.token_hash = ?""",
                (hash_token(raw_token),),
            ).fetchone()
            if not row or row["expires_at"] < now_iso:
                return None
            return dict(row)
        finally:
            conn.close()

    def authenticate_for_checkout(self, email: Any, password: Any) -> Optional[Dict[str, Any]]:
        """Verify credentials for a pending/expired user to safely issue a payment-only checkout token."""
        email_clean = clean_str(email, 120).lower()
        if not email_clean or not isinstance(password, str) or not password or len(password) > 100:
            return None
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT id, email, full_name, phone, role, approval_status, access_expires_at, password_hash
                   FROM users WHERE email = ?""",
                (email_clean,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            if row["approval_status"] in ("rejected", "suspended"):
                return None
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "phone": row["phone"],
                "role": row["role"],
                "approval_status": row["approval_status"],
                "access_expires_at": row["access_expires_at"],
            }
        finally:
            conn.close()

    def get_payment_config(self) -> Dict[str, Any]:
        bank = get_bank_config()
        media_map = self.list_site_media()
        if "payment_qr" in media_map:
            bank["static_qr_url"] = media_map["payment_qr"]
        return {
            "plans": list(PAYMENT_PLANS.values()),
            "bank": bank,
            "payment_mode": self.get_payment_mode(),
            "webhook_configured": bool(os.environ.get("PAYMENT_WEBHOOK_SECRET", "").strip()),
        }

    def _enrich_order_dict(self, row_dict: Dict[str, Any]) -> Dict[str, Any]:
        plan_meta = PAYMENT_PLANS.get(row_dict.get("plan", "monthly"), PAYMENT_PLANS["monthly"])
        out = dict(row_dict)
        out["plan_name"] = plan_meta["name"]
        out["price_label"] = plan_meta["price_label"]
        out["vietqr_url"] = build_vietqr_url(out["amount"], out["code"])
        return out

    def create_payment_order(self, user_id: int, plan_key: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if plan_key not in PAYMENT_PLANS:
            return None, "Gói học không hợp lệ (chọn 1 tháng, 1 năm hoặc vĩnh viễn)."
        plan_meta = PAYMENT_PLANS[plan_key]
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            u = conn.execute("SELECT id, email, full_name, phone, approval_status FROM users WHERE id = ?", (user_id,)).fetchone()
            if not u:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy tài khoản."
            if u["approval_status"] in ("suspended", "rejected"):
                conn.execute("ROLLBACK")
                return None, "Tài khoản đang bị tạm khóa. Vui lòng liên hệ Zalo Cô Trang Kids."
            # Reuse existing open pending/reported order for the exact same plan if recent (<24h)
            existing = conn.execute(
                """SELECT * FROM payment_orders
                   WHERE user_id = ? AND plan = ? AND status IN ('pending', 'reported')
                   ORDER BY id DESC LIMIT 1""",
                (user_id, plan_key),
            ).fetchone()
            if existing:
                conn.execute("COMMIT")
                return self._enrich_order_dict(dict(existing)), None

            code = ""
            for _ in range(12):
                cand = "CTK" + "".join(secrets.choice(CROCKFORD_ALPHA) for _ in range(6))
                taken = conn.execute("SELECT 1 FROM payment_orders WHERE code = ?", (cand,)).fetchone()
                if not taken:
                    code = cand
                    break
            if not code:
                conn.execute("ROLLBACK")
                return None, "Không thể tạo mã đơn hàng lúc này. Vui lòng thử lại."

            cur = conn.execute(
                """INSERT INTO payment_orders (user_id, plan, amount, code, status, created_at)
                   VALUES (?, ?, ?, ?, 'pending', ?)""",
                (user_id, plan_key, plan_meta["amount"], code, now),
            )
            row = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (cur.lastrowid,)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(row)), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def report_payment_order(
        self, user_id: int, order_code: str, payer_note: Any = ""
    ) -> Tuple[Optional[Dict[str, Any]], bool, Optional[str]]:
        """Marks an order as reported by customer; optionally grants ONE-TIME 24h instant access when payment_mode='instant24h'."""
        code_clean = clean_str(order_code, 20).upper()
        note_clean = clean_str(payer_note, 200)
        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        mode = self.get_payment_mode()
        instant_granted = False

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            order = conn.execute(
                "SELECT * FROM payment_orders WHERE code = ? AND user_id = ?",
                (code_clean, user_id),
            ).fetchone()
            if not order:
                conn.execute("ROLLBACK")
                return None, False, "Không tìm thấy đơn thanh toán này."
            if order["status"] == "paid":
                conn.execute("COMMIT")
                return self._enrich_order_dict(dict(order)), False, None
            if order["status"] in ("rejected", "expired"):
                conn.execute("ROLLBACK")
                return None, False, "Đơn thanh toán này đã bị hủy. Vui lòng tạo đơn mới hoặc liên hệ Zalo 0355346135."

            grant_until = order["grant_until"]
            if mode == "instant24h" and grant_until is None:
                # Strict anti-abuse: allow 24h instant preview at most ONCE per account,
                # ONLY when account does NOT already have active paid/approved access, and never after a rejected order!
                prior_used = conn.execute(
                    """SELECT COUNT(*) AS c FROM payment_orders
                       WHERE user_id = ? AND (grant_until IS NOT NULL OR status = 'rejected')""",
                    (user_id,),
                ).fetchone()["c"]
                u = conn.execute("SELECT id, role, approval_status, access_expires_at FROM users WHERE id = ?", (user_id,)).fetchone()
                has_active_access = bool(
                    u
                    and (
                        u["role"] == "admin"
                        or (
                            u["approval_status"] == "approved"
                            and (u["access_expires_at"] is None or u["access_expires_at"] > now_iso)
                        )
                    )
                )
                if prior_used == 0 and u and not has_active_access and u["approval_status"] not in ("suspended", "rejected"):
                    exp_24h = (now_dt + datetime.timedelta(hours=24)).isoformat()
                    grant_until = exp_24h
                    instant_granted = True
                    conn.execute(
                        """UPDATE users
                           SET approval_status = 'approved',
                               access_expires_at = ?,
                               admin_note = 'Tự mở tạm 24h chờ đối soát VietQR'
                           WHERE id = ?""",
                        (exp_24h, user_id),
                    )

            conn.execute(
                """UPDATE payment_orders
                   SET status = 'reported',
                       payer_note = CASE WHEN ? != '' THEN ? ELSE payer_note END,
                       reported_at = COALESCE(reported_at, ?),
                       grant_until = ?
                   WHERE id = ?""",
                (note_clean, note_clean, now_iso, grant_until, order["id"]),
            )
            updated = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order["id"],)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(updated)), instant_granted, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def _grant_plan_in_tx(self, conn: sqlite3.Connection, user_id: int, plan_key: str, admin_id: Optional[int], note: str) -> None:
        plan_meta = PAYMENT_PLANS[plan_key]
        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        u = conn.execute("SELECT id, role, approval_status, access_expires_at FROM users WHERE id = ?", (user_id,)).fetchone()
        if not u or u["role"] == "admin":
            return
        if plan_meta["days"] is None:
            new_exp = None
        else:
            base_dt = now_dt
            if u["approval_status"] == "approved" and u["access_expires_at"] is None:
                # Already lifetime — keep lifetime!
                new_exp = None
            else:
                if u["approval_status"] == "approved" and u["access_expires_at"] and u["access_expires_at"] > now_iso:
                    # Only ignore temporary 24h preview expiry; preserve every remaining second of real paid access!
                    is_temp_preview = bool(
                        conn.execute(
                            "SELECT 1 FROM payment_orders WHERE user_id = ? AND grant_until = ? LIMIT 1",
                            (user_id, u["access_expires_at"]),
                        ).fetchone()
                    )
                    if not is_temp_preview:
                        try:
                            parsed = datetime.datetime.fromisoformat(u["access_expires_at"])
                            if parsed.tzinfo is None:
                                parsed = parsed.replace(tzinfo=datetime.timezone.utc)
                            base_dt = parsed
                        except Exception:
                            base_dt = now_dt
                new_exp = (base_dt + datetime.timedelta(days=int(plan_meta["days"]))).isoformat()

        conn.execute(
            """UPDATE users
               SET approval_status = 'approved',
                   access_expires_at = ?,
                   approved_by = COALESCE(?, approved_by),
                   approved_at = ?,
                   admin_note = ?
               WHERE id = ?""",
            (new_exp, admin_id, now_iso, clean_str(note, 200), user_id),
        )

    def admin_list_payments(self) -> Dict[str, Any]:
        conn = self.connect()
        try:
            rows = conn.execute(
                """SELECT o.*, u.email AS user_email, u.full_name AS user_name, u.phone AS user_phone,
                          u.approval_status AS user_status, u.access_expires_at AS user_expires_at
                   FROM payment_orders o
                   JOIN users u ON u.id = o.user_id
                   ORDER BY
                     CASE o.status WHEN 'reported' THEN 0 WHEN 'pending' THEN 1 WHEN 'paid' THEN 2 ELSE 3 END,
                     o.id DESC
                   LIMIT 200"""
            ).fetchall()
            orders = [self._enrich_order_dict(dict(r)) for r in rows]
            stats = {"total": len(orders), "reported": 0, "pending": 0, "paid": 0, "revenue": 0}
            for o in orders:
                st = o["status"]
                if st in ("reported", "pending", "paid"):
                    stats[st] += 1
                if st == "paid":
                    stats["revenue"] += int(o["amount"] or 0)
            return {
                "stats": stats,
                "orders": orders,
                "payment_mode": self.get_payment_mode(),
                "webhook_configured": bool(os.environ.get("PAYMENT_WEBHOOK_SECRET", "").strip()),
            }
        finally:
            conn.close()

    def admin_resolve_payment_order(
        self, admin_id: int, order_id: int, action: str, note: Optional[str] = None
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if action not in ("approve", "reject"):
            return None, "Hành động xử lý đơn không hợp lệ."
        now_iso = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            order = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order_id,)).fetchone()
            if not order:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy đơn thanh toán."
            if order["status"] == "paid":
                conn.execute("ROLLBACK")
                return None, "Đơn thanh toán này đã được xác nhận trước đó."

            note_clean = clean_str(note, 200) if note is not None else order["admin_note"]
            if action == "approve":
                conn.execute(
                    """UPDATE payment_orders
                       SET status = 'paid', paid_at = ?, approved_by = ?, admin_note = ?
                       WHERE id = ?""",
                    (now_iso, admin_id, note_clean or "Đã xác nhận thanh toán VietQR", order_id),
                )
                self._grant_plan_in_tx(
                    conn,
                    order["user_id"],
                    order["plan"],
                    admin_id,
                    f"Đã thanh toán {PAYMENT_PLANS[order['plan']]['name']} ({order['code']})",
                )
            else:
                conn.execute(
                    """UPDATE payment_orders
                       SET status = 'rejected', approved_by = ?, admin_note = ?
                       WHERE id = ?""",
                    (admin_id, note_clean or "Không tìm thấy giao dịch chuyển khoản", order_id),
                )
                # Revoke ONLY if user's current entitlement is still that exact temporary 24h preview (never revoke separate paid access!)
                if order["grant_until"] is not None:
                    cur_u = conn.execute(
                        "SELECT access_expires_at, role FROM users WHERE id = ?",
                        (order["user_id"],),
                    ).fetchone()
                    if cur_u and cur_u["role"] != "admin" and cur_u["access_expires_at"] == order["grant_until"]:
                        conn.execute(
                            "UPDATE users SET approval_status = 'suspended', admin_note = 'Thu hồi do đơn thanh toán bị từ chối' WHERE id = ? AND role != 'admin'",
                            (order["user_id"],),
                        )
                        conn.execute("DELETE FROM sessions WHERE user_id = ?", (order["user_id"],))

            updated = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order_id,)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(updated)), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def process_payment_webhook(
        self, txn_id: str, transfer_amount: int, content: str, transfer_type: str = "in"
    ) -> Tuple[Optional[Dict[str, Any]], str]:
        """Idempotent automatic bank transfer matching (SePay / Casso compatible)."""
        if str(transfer_type).lower() not in ("in", "credit", "+"):
            return None, "ignored_outgoing"
        txn_clean = clean_str(str(txn_id), 120)
        if not txn_clean:
            return None, "missing_txn_id"
        m = ORDER_CODE_RE.search(str(content or ""))
        if not m:
            return None, "no_order_code"
        code = m.group(0).upper()
        now_iso = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            dup = conn.execute("SELECT id, code FROM payment_orders WHERE provider_txn_id = ?", (txn_clean,)).fetchone()
            if dup:
                conn.execute("COMMIT")
                return {"id": dup["id"], "code": dup["code"], "deduplicated": True}, "already_processed"

            order = conn.execute("SELECT * FROM payment_orders WHERE code = ?", (code,)).fetchone()
            if not order:
                conn.execute("ROLLBACK")
                return None, "order_not_found"
            if order["status"] not in ("pending", "reported"):
                conn.execute("COMMIT")
                return {"id": order["id"], "code": code, "deduplicated": True}, "already_settled"
            if int(transfer_amount) < int(order["amount"]):
                conn.execute("ROLLBACK")
                return None, "insufficient_amount"

            # Never allow a webhook to unban an account explicitly suspended/rejected by Admin!
            owner_row = conn.execute("SELECT approval_status FROM users WHERE id = ?", (order["user_id"],)).fetchone()
            if not owner_row or owner_row["approval_status"] in ("suspended", "rejected"):
                conn.execute("ROLLBACK")
                return None, "user_suspended"

            conn.execute(
                """UPDATE payment_orders
                   SET status = 'paid', paid_at = ?, provider_txn_id = ?, admin_note = 'Tự động khớp Webhook VietQR BIDV'
                   WHERE id = ?""",
                (now_iso, txn_clean, order["id"]),
            )
            self._grant_plan_in_tx(
                conn,
                order["user_id"],
                order["plan"],
                None,
                f"Tự động kích hoạt {PAYMENT_PLANS[order['plan']]['name']} ({code})",
            )
            updated = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order["id"],)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(updated)), "paid"
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Admin Custom Media Upload CMS (site_bg, cert_bg, payment_qr, world_card:<id>) ----------

    def is_valid_media_slot(self, slot: str) -> bool:
        if slot in ("site_bg", "cert_bg", "payment_qr"):
            return True
        if slot.startswith("world_card:"):
            tid = slot.split(":", 1)[1]
            return tid in VALID_GAMES_BY_TOPIC
        return False

    def list_site_media(self) -> Dict[str, str]:
        conn = self.connect()
        try:
            rows = conn.execute("SELECT slot, sha256 FROM site_media").fetchall()
            return {
                r["slot"]: f"/media/{urllib.parse.quote(r['slot'], safe=':')}?v={r['sha256'][:10]}"
                for r in rows
            }
        finally:
            conn.close()

    def get_site_media(self, slot: str) -> Optional[Dict[str, Any]]:
        if not self.is_valid_media_slot(slot):
            return None
        conn = self.connect()
        try:
            row = conn.execute(
                "SELECT slot, mime, data, sha256, size, updated_at FROM site_media WHERE slot = ?",
                (slot,),
            ).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def put_site_media(self, slot: str, mime: str, data_bytes: bytes, admin_id: int) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if not self.is_valid_media_slot(slot):
            return None, "Vị trí ảnh không hợp lệ."
        if mime not in ("image/png", "image/jpeg", "image/webp"):
            return None, "Chỉ hỗ trợ định dạng ảnh PNG, JPG hoặc WebP."
        if not data_bytes or len(data_bytes) > 1_600_000:
            return None, "Ảnh tải lên phải nhỏ hơn 1.5 MB."
        digest = hashlib.sha256(data_bytes).hexdigest()
        now_iso = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """INSERT INTO site_media (slot, mime, data, sha256, size, updated_by, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(slot) DO UPDATE SET
                     mime = excluded.mime,
                     data = excluded.data,
                     sha256 = excluded.sha256,
                     size = excluded.size,
                     updated_by = excluded.updated_by,
                     updated_at = excluded.updated_at""",
                (slot, mime, sqlite3.Binary(data_bytes), digest, len(data_bytes), admin_id, now_iso),
            )
            conn.execute("COMMIT")
            return {
                "slot": slot,
                "url": f"/media/{urllib.parse.quote(slot, safe=':')}?v={digest[:10]}",
                "size": len(data_bytes),
                "mime": mime,
            }, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def delete_site_media(self, slot: str) -> bool:
        if not self.is_valid_media_slot(slot):
            return False
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM site_media WHERE slot = ?", (slot,))
            return True
        finally:
            conn.close()
