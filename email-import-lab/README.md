# Email import delivery lab

Research branch only. No public signup, Google OAuth credentials, Gmail API, long-term music storage, or production deployment. This lab keeps at most five manually provisioned mailboxes in a Worker secret and queued PDFs in private R2. R&D design deliberately avoids D1 until signup, quotas and multi-device receipts need a database.

## Run tests without a Cloudflare account

```sh
npm ci
npm test
npm run check
```

The tests parse real multipart MIME, verify document bytes, mailbox isolation, expiry, rejection and idempotent deletion with an in-memory R2 substitute. The dry run checks bundling, not a real service. A locally simulated routing test is possible with Wrangler's documented local email endpoint: https://developers.cloudflare.com/email-service/observability/local-development/routing/.

To create an ephemeral mailbox for local testing, run `npm run provision -- tester@example.com import-lab.example.invalid` and copy the LAB_MAILBOXES value into an ignored .dev.vars file. Keep the device access key private. Run `npm run dev` and use the local email endpoint to inject a MIME email with PDF attachment. The HTTPS-only mobile client is intended for the subsequent hosted staging test.

## Hosted staging (not deployed)

**Default address route:** Cloudflare documentation now mentions enabling the Worker's own email address without a custom zone. In the dashboard, check whether this is available. The lab supports a fixed assigned receiving address: use `npm run provision -- tester@example.com assigned-worker-address@example.com`. This requires a random private email subject code (displayed after connecting in AriaScore). This avoids relying on a predictable address and sender alone. The Worker HTTP API uses its default HTTPS workers.dev endpoint and bearer authentication. No DNS migration is needed if this email feature is available. Do not use a standard HTTPS Worker URL as an email address; use the exact email address Cloudflare assigns.

1. Use a dedicated subdomain (e.g. import-lab.layneinteractive.com) and a distinct HTTPS API host; do not change existing root-domain mail routing. Verify Cloudflare account, DNS delegation, R2/Workers plan, spend limits and email routing first.
2. Create a **private, dedicated** R2 bucket; set lifecycle expiration for pending/ to seven days, retain the default abort-incomplete-multipart rule. The Worker also excludes expired objects and periodically deletes them. No public bucket endpoint.
3. Set IMPORT_DOMAIN to the staging email subdomain. Configure explicit Cloudflare Email Routing addresses on that subdomain to this Worker (catch-all is only supported on the apex domain). Every unknown recipient, sender mismatch, invalid attachment or over-limit batch is rejected. Sender allowlisting alone is not proof of sender identity; the unpredictable mailbox address is another barrier. Use synthetic documents and a small set of trusted testers only.
4. Run the provision script for each test sender. Configure LAB_MAILBOXES as a Worker secret; never commit plaintext tokens or team credentials. The default HTTPS workers.dev hostname is sufficient for staging; the API requires bearer authentication. Add a request rate limit and usage alerts; Workers plan and R2 charges are separate. Use only a small controlled cohort until abuse, malicious PDF, crash recovery and cost tests pass.
5. Set `APP_VARIANT` to preview and `EXPO_PUBLIC_BUILD_MODE=preview`, and set `EXPO_PUBLIC_EMAIL_IMPORT_API_URL` to the verified HTTPS API origin in a development/internal JS bundle. The Settings > Email imports (Lab) section is hidden when not configured or in production mode. No native dependencies added. Do not publish to the normal preview channel; an existing dev client or explicitly isolated lab bundle is preferred.
6. Enter the device key, send a synthetic disposable PDF from the allowlisted sender, refresh, import, check the local library, then sync through AriaScore's existing cloud mechanism. Verify the staged object disappeared only after saving. Test interruptions between download/save/acknowledgment, second devices, deleted mail, duplicate attachments and invalid PDFs.
7. Revoke the mailbox by removing it from LAB_MAILBOXES; purge its pending/ prefix if any objects remain. Rotate both mailbox address and device token for a new test.

## Contract and limitations

- GET /v1/inbox: list current pending attachments for the authenticated mailbox.
- GET /v1/inbox/:sha256: download bytes; client checks size and SHA-256 plus native PDF page count.
- DELETE /v1/inbox/:sha256: acknowledgment; idempotent.
- Raw messages limited to 16 MiB; PDF attachment max 10 MiB, up to three distinct PDFs per message and best-effort maximum 25 pending per mailbox. MIME/PDF header checks are only preliminary; no antivirus or active-content sandbox is included.
- Device key is memory-only. Deterministic local filename means acknowledgment retries on the same device do not create a second database record. Same PDF separately imported through a different path or on a different device still needs reconciliation testing. Distinct devices can download simultaneously before one acknowledges; production needs stable cross-device deduplication and claim/receipt semantics. This lab does not promise exactly-once cross-device delivery. A local DB failure can leave a reusable file, but no backend acknowledgment occurs.
- Local save is intentionally simple (filename-derived title; metadata editable afterward). A normal cloud sync is requested, but not required for acknowledgment. If the device is offline after saving, this is a local-library import, not confirmed cloud backup.
- Manual refresh/import only in this first version. No silent background task, persistent credentials, push notifications, custom domain change, or billing enrollment. Introduce a secure pairing and opt-in background polling after testing on devices; don't store bearer keys in AsyncStorage.
- Seven-day expiry means users who never pull a pending attachment will lose it from the delivery queue. Original emails remain in the sender's mailbox.
