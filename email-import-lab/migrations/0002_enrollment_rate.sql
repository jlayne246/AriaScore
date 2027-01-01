ALTER TABLE mailboxes ADD COLUMN enrollment_rate_key TEXT;
CREATE INDEX IF NOT EXISTS mailbox_enrollment_rate ON mailboxes(enrollment_rate_key,created_at);
CREATE INDEX IF NOT EXISTS mailbox_sender_created ON mailboxes(sender,created_at);
