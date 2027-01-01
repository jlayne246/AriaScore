ALTER TABLE mailboxes ADD COLUMN account_uid TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS mailbox_active_account ON mailboxes(account_uid) WHERE account_uid IS NOT NULL AND revoked_at IS NULL;
