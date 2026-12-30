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

CREATE TABLE IF NOT EXISTS fajr_challenges(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 start_date TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fajr_challenge_plans(
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 plan_name TEXT NOT NULL,
 days_count INTEGER NOT NULL,
 min_kind TEXT NOT NULL,
 start_date TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fajr_groups(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 code TEXT NOT NULL UNIQUE,
 creator_id TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fajr_group_members(
 group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role TEXT NOT NULL DEFAULT 'member',
 joined_at TEXT NOT NULL,
 PRIMARY KEY(group_id,user_id)
);
CREATE TABLE IF NOT EXISTS fajr_group_encouragements(
 id TEXT PRIMARY KEY,
 group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,
 from_user_id TEXT NOT NULL REFERENCES users(id),
 to_user_id TEXT NOT NULL REFERENCES users(id),
 message TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fajr_group_reminders(
 id TEXT PRIMARY KEY,
 group_id TEXT NOT NULL REFERENCES fajr_groups(id) ON DELETE CASCADE,
 from_user_id TEXT NOT NULL REFERENCES users(id),
 message TEXT NOT NULL,
 created_at TEXT NOT NULL
);
