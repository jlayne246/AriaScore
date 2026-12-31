# Drive file-only diagnostic

Android package: `com.jlayne246.ariascore.diagnostic`. No store submission. The original APK did not support OTA; the new combined diagnostic APK supports only the isolated diagnostic-email channel. The single EAS Android build uses the existing `diagnostic` profile and its configured signing credentials. Verify the actual APK signing SHA-1 for this package in the ariascore-cloud Google Cloud project; the repository debug key's fingerprint is not necessarily the EAS signing fingerprint. GitHub Actions requires the explicitly marked commit to initiate the build and will not initiate a new paid build on a workflow rerun.

Use a fresh test Google account (add it as an OAuth test user if necessary), not one that previously granted restricted Drive permission. Use disposable PDFs only. The app creates or uses a real AriaScore library on that account and may move successfully imported Inbox test PDFs to Trash.

1. Connect in Settings > Cloud & Sync. Confirm no full-Drive permission prompt.
2. Run Advanced > Run diagnostic test. Verify upload, download checksum, revision and quota results.
3. Import a disposable PDF locally; sync, then download on a second device with the same diagnostic build/account. Test setlists and annotation changes.
4. Enable Discover new PDFs, and check that AriaScore/Inbox is created.
5. From Google Drive directly upload a new disposable PDF into Inbox. Refresh the app and check whether discovery sees it. Record whether the file is imported, invisible, or errors; check the original remains in Drive if not imported.
6. Repeat after closing and reopening the app and with automatic sync enabled.
7. Compare existing app-managed files on both devices. Do not infer folder-wide access from successful app-created file operations.

A successful empty Inbox scan is not proof that the Inbox is actually empty. Externally added files may be invisible under drive.file. This branch preserves the previous feature implementation except the scope and diagnostic visibility/copy; it is not a migration or a production rollout.

## Combined email import test

The GitHub Actions **Combined AriaScore diagnostic APK** workflow builds locally with Gradle (no EAS build) and bundles the public staging Worker origin. It is triggered only by an explicit `[diagnostic-email-apk]` commit marker. It includes the APK signing fingerprint in the artifact; Android may refuse an in-place install if the installed EAS APK has a different signer. Preserve diagnostic data before choosing to replace it. The Google OAuth Android client must match the package and actual signing SHA-1; do not change the production verification request for this test.

In Settings > Email imports (Lab), enter the private device key, connect, and import the pending test PDF. Confirm that the library contains a readable score and that the pending object disappears only after durable local save. Email import can be tested without connecting Google Drive. Use only disposable PDFs and never store the device key or email subject code in source, logs, or CI variables.

## Isolated diagnostic OTA

The OTA-enabled combined APK uses channel `diagnostic-email` and runtime `2.0.0-diagnostic-email.1`. These are separate from production and preview. The older diagnostic APKs have updates disabled and must be replaced once. A commit containing `[diagnostic-email-ota]` on this branch explicitly requests an Android-only JavaScript/assets update through the separate workflow using the existing Expo token; do not use that marker for native changes. The channel must be linked to its own diagnostic branch in Expo before publication; create it if absent and verify its mapping. No OTA is published automatically by an APK build. Native changes require a new diagnostic APK and a corresponding runtime bump in both Expo config and Android flavor resources. Keep the diagnostic package and signer unchanged for in-place installs.

## Migration candidate, 31 December 2026

Device tests reported successful upload, cross-device synchronization, email attachment import, R2 deletion and airplane-mode reading. Externally placed Drive Inbox files were not discovered with the per-file grant. Retire Drive Inbox discovery rather than requesting broader permissions. Disable discovery even for old saved preferences; no background/manual scan or Inbox cleanup takes place. Existing inbox files and historical records are retained. Import through the operating system Files picker or Library > + > Email imports. This OTA is diagnostic only and maintains the existing manually provisioned test mailbox, in-memory key and private R2. Reopen Email imports during the same app session to reconnect automatically. The diagnostic OTA workflow establishes its own same-name branch and channel.

### Production release gates

- Replace the manual lab configuration with a verified mailbox enrollment service, independent of Google Drive. A candidate is a short-lived, single-use enrollment challenge emailed from the intended sender; validate sender authentication, destination, challenge expiry and replay. Issue device access keys only to the initiating authenticated enrollment session; store only hashes server-side. Require rate limits and quotas before enabling enrollment for arbitrary users.
- Allocate random recipient aliases per mailbox; isolate records and object keys, provide device revocation and account deletion, retain pending PDFs for at most seven days. No public R2 access. Do not store raw messages or log challenges, tokens, filenames or attachment bytes. Limit abusive senders, attachment sizes, message counts and total storage; validate PDF contents and authorization before acknowledging delivery. Make deletion and acknowledgments idempotent. Monitor costs and configure usage notifications.
- Persist credentials only in platform secure storage (requires a native update if not available), add explicit forget/revoke and optionally foreground refresh; keep import and Drive sync independent. Test retry, duplicates, cross-device, quotas, malformed inputs, offline mode and server failures.
- Audit all Android/iOS native authorization paths, retire unused discovery APIs and restricted scopes, preserve existing managed library and test migration from previous grants. Update privacy disclosure, OAuth configured scopes and verification submission only after regression and migration checks. Do not cancel the current Google verification or deploy to production in this diagnostic phase.
