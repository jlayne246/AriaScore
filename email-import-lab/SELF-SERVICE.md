# Self-service enrollment — isolated research branch

This research code supports the existing manually provisioned mailboxes. D1 setup has been confirmed; self-service enrollment requires an administrator-configured private beta invitation. Without a secret, signup fails closed. No new EAS build is required for backend testing.

## Setup (after CI)

* Confirm the private R2 bucket has pending/ lifecycle expiry at seven days.
* Enable subaddressing on the existing Email Routing zone; keep import@layneinteractive.com routed to the Worker. No catch-all rule.
* D1 database binding MAILBOX_DB uses the supplied database ID in wrangler.jsonc. Confirm its account and database name in the dashboard.
* From email-import-lab, after authenticated Wrangler login: `npx wrangler d1 migrations apply ariascore-email-import-lab --remote`. This creates only the research mailbox table/indexes. Never put API credentials in the repository.
* Deploy with SELF_SERVICE_ENABLED true only for invitation-gated testing: add ENROLLMENT_INVITE as a Worker runtime secret (random, at least 24 characters). Do not use an existing mailbox access key. Share with selected testers privately; rotate/revoke after testing. Do not expose public signup until capacity/abuse tests, real Gmail/Outlook authentication checks, client secure storage and privacy review are complete. Existing auto-deployment tracks research/email-import, not this branch.

## API
* POST /v1/enrollment (JSON {sender,invite}): returns a 256-bit device bearer token, random import address and a separate one-time verification recipient, expires in 30 min. Token returned once, only its SHA-256 digest stored. Store securely on device; never send token by email. This route is disabled unless SELF_SERVICE_ENABLED is true and the separate invitation secret is configured; the invitation must match.
* User sends a blank plain email from sender to verificationAddress. Any subject works. No attachments. Worker requires trusted first Cloudflare Authentication-Results DMARC pass with aligned From domain, exactly one From and matching envelope sender. The implementation intentionally rejects uncommon or ambiguous header formats; validate real provider behavior before release. DMARC authenticates domain alignment, not individual mailbox ownership; possession of the one-time challenge and the sender match are additional defenses. No outbound email service.
* GET /v1/mailbox with bearer token returns verification state and assigned address. Once verified, send PDFs to that permanent address with any subject. Existing /v1/inbox routes then work with the new device key. Unverified keys cannot list/read/delete PDFs.
* DELETE /v1/mailbox revokes token and clears pending objects, with R2 expiry as interruption fallback. User must keep their token until local app supports secure storage. No recovery or device pairing yet.
* Beta limits: 20 live/pending dynamic mailboxes, 10 registrations per rolling 24h, 10 PDF attachments/day per mailbox, existing 25 pending best-effort cutoff, 10 MiB/file. Daily limits are atomic D1 updates. Quota reservation precedes writes and can be consumed by retries; this is deliberate fail-closed behavior. R2 pending limit remains best effort under concurrency; do not call this a production cost ceiling. Unknown recipients are rejected before MIME parsing.

## Testing
The SQLite-backed Node 24 tests exercise actual migration SQL, token hashing, one-time sender challenge, verified state, sender separation, per-mailbox quota and revocation, daily limits, spoofed header rejection, and expiration. Existing worker tests continue to cover MIME, R2 and retrieval. CI also runs Wrangler dry-run; no real deployment is made by the test workflow.
Remaining: real Cloudflare MX header and plus-address tests, full integration test with D1/R2, concurrent import/ack/revocation race tests, quotas and abuse/DoS review, secure on-device enrollment UI, pairing/recovery, user-visible privacy and deletion policy. Registration must stay gated until these pass.
