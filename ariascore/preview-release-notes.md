# Android preview release notes

## 2026-12-22 — Targeted reader navigation OTA

Source: development commit `a6f219b8239e12b825b6de97b93c16f3bad000cd` and its compatible JavaScript changes.

- Continuous page scrubbing and page/spread navigation arrows.
- Existing thumbnail previews, bookmark markers and setlist page limits are preserved.
- Includes the compatible JavaScript improvements already present on development, without rolling them back.
- The native Material You launcher icon changes are excluded from this release branch only. They remain on development for the next native build.

Deployment: Android preview only. The existing CI native compatibility check against the latest finished preview APK remains mandatory.
