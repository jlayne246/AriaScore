# Firebase account ownership experiment

This branch must not be deployed to the existing Worker yet. It adds an opt-in v2 account API on top of the staged enrollment changes, with no production configuration change. Do not claim a real mailbox until the account client is ready: claiming retires the legacy access key.

- Apply migrations 0002 and 0003 to a **separate test D1** before enabling this feature. Use separate R2, Worker and routing for testing.
- Set ACCOUNT_AUTH_ENABLED=true and FIREBASE_WEB_API_KEY to the Firebase web client API key for ariascore-cloud in that isolated Worker. No Firebase service account or Apple signing key is required here.
- Authorize v2 requests with Firebase ID tokens, not Google OAuth access tokens. Firebase online lookup checks identity; only verified accounts using Google, Apple or email/password are supported. UID is the owner, independently of the verified import sender. Email verification remains required.
- POST /v2/mailbox/claim {accessKey} links a verified dynamic mailbox, preserving its alias and pending objects, and retires its prior key atomically.
- GET /v2/mailbox, GET /v2/inbox, GET/DELETE /v2/inbox/:id, DELETE /v2/mailbox mirror the v1 endpoints for the linked UID. A missing link returns 404. Never send a key in URL or logs.
- Existing v1 access remains available for unclaimed mailboxes. Account provisioning, the app login UX, account deletion lifecycle, recovery, multi-device login, and production rollout remain separate follow-up work.
- Online lookups introduce request latency and quota usage. Before broad release, evaluate short-lived local ID-token verification with revocation checks for sensitive operations.
