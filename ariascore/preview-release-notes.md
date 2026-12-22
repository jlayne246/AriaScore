# Android preview release notes

## 2026-12-22 — Reader page navigation

Source change: `a6f219b8239e12b825b6de97b93c16f3bad000cd`.

- Continuous page scrubbing, with the selected page committed on release.
- Previous and next arrows navigate one page or spread and respect setlist page bounds.
- Existing page thumbnails and bookmark markers remain available.

Deployment target: Android `preview` channel. The CI deployment checks the latest compatible completed SDK 58 preview build before publishing; no production update is requested.
