CREATE TABLE IF NOT EXISTS mailboxes (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  sender TEXT NOT NULL,
  challenge_hash TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  verified_at INTEGER,
  revoked_at INTEGER,
  quota_day TEXT,
  quota_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mailbox_created ON mailboxes(created_at);
CREATE INDEX IF NOT EXISTS mailbox_expiry ON mailboxes(expires_at);
