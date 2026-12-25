-- Cloudflare D1 schema cho LTMsav Backend (theo kiến trúc HyperTheme VN)
-- Bảo mật: mật khẩu băm PBKDF2-HMAC-SHA256 + salt; bearer token lưu SHA-256 hash.
-- Lưu trữ gọn: user_id PRIMARY KEY trong user_backups => đúng 1 bản mới nhất/user.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  recovery_pin_hash TEXT,
  recovery_pin_salt TEXT,
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'locked'
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  device_name TEXT,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- 1 USER = ĐÚNG 1 BẢN BACKUP MỚI NHẤT (INSERT ... ON CONFLICT(user_id) DO UPDATE)
CREATE TABLE IF NOT EXISTS user_backups (
  user_id INTEGER PRIMARY KEY,
  payload_base64 TEXT NOT NULL,
  is_encrypted INTEGER NOT NULL DEFAULT 0,
  checksum TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  schema_version INTEGER NOT NULL,
  app_version TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS market_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  source TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_usage_daily (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  target_user_id INTEGER,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO app_config (key, value) VALUES
  ('latest_version', '4.0.0'),
  ('maintenance_mode', 'false'),
  ('notice', ''),
  ('gold_api_url', 'https://www.vang.today/api/prices');

CREATE TABLE IF NOT EXISTS balance_shares (
  token TEXT PRIMARY KEY,
  owner_user_id INTEGER NOT NULL,
  owner_name TEXT NOT NULL,
  label TEXT NOT NULL,
  target_username TEXT,
  snapshot_json TEXT NOT NULL,
  expires_at INTEGER,
  revoked INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_shares_owner ON balance_shares(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_shares_target ON balance_shares(target_username);
