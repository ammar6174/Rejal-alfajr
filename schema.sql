PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, batch TEXT NOT NULL CHECK(batch IN ('1','2','3','4','5','other')),
 password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, photo TEXT DEFAULT '',
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
 token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS prayer_logs(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 prayer_date TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('mosque','group','alone','qada')),
 points INTEGER NOT NULL,created_at TEXT NOT NULL,
 UNIQUE(user_id,prayer_date)
);
CREATE INDEX IF NOT EXISTS prayer_date_idx ON prayer_logs(prayer_date);
CREATE INDEX IF NOT EXISTS prayer_user_idx ON prayer_logs(user_id,prayer_date);
