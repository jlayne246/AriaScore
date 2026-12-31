# Drive file-only diagnostic

Android package: `com.jlayne246.ariascore.diagnostic`. No OTA updates; no EAS deployment. APK is signed using the existing repository diagnostic/debug key. Its SHA-1 is `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. If Google authorization fails due to OAuth client configuration, register/verify that package and SHA-1 in the ariascore-cloud Google Cloud project.

Use a fresh test Google account (add it as an OAuth test user if necessary), not one that previously granted restricted Drive permission. Use disposable PDFs only. The app creates or uses a real AriaScore library on that account and may move successfully imported Inbox test PDFs to Trash.

1. Connect in Settings > Cloud & Sync. Confirm no full-Drive permission prompt.
2. Run Advanced > Run diagnostic test. Verify upload, download checksum, revision and quota results.
3. Import a disposable PDF locally; sync, then download on a second device with the same diagnostic build/account. Test setlists and annotation changes.
4. Enable Discover new PDFs, and check that AriaScore/Inbox is created.
5. From Google Drive directly upload a new disposable PDF into Inbox. Refresh the app and check whether discovery sees it. Record whether the file is imported, invisible, or errors; check the original remains in Drive if not imported.
6. Repeat after closing and reopening the app and with automatic sync enabled.
7. Compare existing app-managed files on both devices. Do not infer folder-wide access from successful app-created file operations.

A successful empty Inbox scan is not proof that the Inbox is actually empty. Externally added files may be invisible under drive.file. This branch preserves the previous feature implementation except the scope and diagnostic visibility/copy; it is not a migration or a production rollout.
