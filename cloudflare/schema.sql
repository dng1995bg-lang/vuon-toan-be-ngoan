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

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_children_user ON children(user_id);
CREATE INDEX IF NOT EXISTS idx_progress_child ON game_progress(child_id);
CREATE INDEX IF NOT EXISTS idx_history_child ON play_history(child_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_certs_child ON certificates(child_id, awarded_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_history_child_play ON play_history(child_id, play_id) WHERE play_id IS NOT NULL;
