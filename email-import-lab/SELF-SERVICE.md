# Self-service enrollment — isolated research branch

Public beta enrollment removes the invitation from the user flow. It is **not** an unlimited registration service.

## Before deployment
1. Apply both D1 migrations to the research database (the second adds a short-lived keyed network identifier and indexes):
   `npx wrangler d1 migrations apply ariascore-email-import-lab --remote`.
2. Create a fresh, randomly generated server-only Worker secret `ENROLLMENT_RATE_SECRET` (at least 24 characters; do not share it or reuse the old beta invite).
3. Deploy the tested branch with `SELF_SERVICE_ENABLED=true` and `OPEN_ENROLLMENT_ENABLED=true`. The endpoint fails closed if the secret or migration is missing. Existing verified mailbox keys continue working.
4. Keep the private R2 bucket, seven-day pending-object expiry, and existing import-address subaddressing. No catch-all rule.
5. To stop new signup set SELF_SERVICE_ENABLED=false. Existing verified mailboxes remain usable. To return to invite-only mode set OPEN_ENROLLMENT_ENABLED=false and configure ENROLLMENT_INVITE.

## User flow
POST /v1/enrollment accepts JSON {sender} in open mode; the server returns a one-time verification address, unique permanent import address and random 256-bit access key. Only the SHA-256 digest of the access key is stored. The sender must send a blank message to the verification address within 30 minutes. The existing conservative DMARC, From and envelope checks remain mandatory. Any subject is accepted once verified. No Google APIs or outgoing email service.

GET /v1/mailbox reports verification status; verified access keys can access /v1/inbox. DELETE /v1/mailbox revokes the key and removes pending files, with R2 lifecycle expiry as fallback. Credentials are device-specific; users should keep a private recovery copy.

## Beta abuse and cost bounds
20 active/pending mailboxes, 10 registrations per rolling 24 hours globally, 4 per connecting IP per rolling 24 hours, 2 per sender per rolling 24 hours, and one outstanding challenge per sender. Rate identifiers are HMACs of Cloudflare's connecting IP, not raw IPs; scheduled cleanup clears them after their rolling window (within six hours of expiry while open enrollment is enabled). When disabling signup, keep OPEN_ENROLLMENT_ENABLED true so cleanup still clears identifiers. Do not log request bodies or secrets. The SQL insert enforces all quotas atomically. This remains susceptible to distributed signup saturation; monitor availability and use additional edge abuse controls before scaling. The existing daily 10 PDFs/mailbox, best-effort 25 pending, 10 MiB/file and seven-day expiry limits remain. These are not an absolute cost ceiling.

## Tests
Node SQLite tests cover open and gated enrollment, missing server secret, per-sender/network/global limits, verification, isolation, quota, revocation and expiry. Verify real provider headers and multi-device behavior before public production release.
