# AriaScore 2.0.0 — Android beta 1 refresh

Release branch: `release/2.0.0-beta`. This is a stabilisation baseline from the validated themed-icons commit (development plus the icon change); the functional cloud-sync branch is included; gesture research, scanning and practice R&D remain separate.

## Release notes
- Offline score library, PDF import, single/double-page reader, bookmarks, setlists and reader display controls.
- Layered pen/highlighter annotations and score/setlist PDF export.
- Metronome, pitch keyboard and chromatic tuner.
- Android themed launcher icon.
- Optional Google Drive cloud library, manual/bulk transfer, metadata and supported extras, setlists and opt-in automatic sync/discovery (subject to Google OAuth test-user access).
- Beta-only OTA delivery on runtime `2.0.0-beta.2`.

### Fresh tester baseline (21 December 2026)
- Embed the latest validated beta JavaScript rather than relying on testers to install prior OTAs.
- Include guided onboarding, compact-screen music utilities, and the Play Store Cloud & Sync settings.
- Include startup OTA application and the safe restart flow, initial cloud connection progress, unified Dashboard counters, and continuous automatic download batches.
- Include serialized Library/Setlists refreshes, transient SQLite retries, retained cached catalogues and read-only cloud catalogue inspection.
- Keep the existing package, Play signing setup, `beta` channel and compatible runtime. Existing users retain local data on upgrade; no automatic Play submission or cloud-data reset.
- Device acceptance remains required for first launch, OAuth test-user connection, a large library download, and navigation during synchronization.

## Build/distribution
The `beta` EAS build profile uses the existing Play Store application ID and remote upload credentials, a production AAB and the isolated `beta` update channel (production EAS environment; no preview or production-channel publish). Build after CI with:

```sh
cd ariascore
npx eas-cli build --platform android --profile beta
```

Before upload, confirm the AAB version code is greater than all previous Play uploads and its certificate matches the registered upload key. Verify package ID, runtime, channel, and permission declarations in the actual signed artifact. Upload via Play Console > Testing > Internal testing. The optional `internal-beta` submission profile is draft-only; there is no automatic Play submission. Do not promote to public production.

## OTA procedure
The refreshed AAB embeds the currently validated beta baseline; the build job does not publish an OTA. Before requesting a beta update, verify the completed beta build's exact Git SHA and channel mapping, install it and confirm native behavior. From the release branch, compare that build SHA through HEAD (including all native files, config, dependencies and lockfiles). If native inputs differ, produce a new signed AAB and bump the runtime; never send incompatible JavaScript to the installed build. Verify the beta EAS channel is mapped only to the beta update branch before publishing. Use the guarded script below from the repository root with a full tested build SHA; it refuses dirty trees, incorrect branches and native changes. Publication is an explicit separate action.

```sh
bash ariascore/scripts/publish-beta-ota.sh TESTED_BUILD_SHA
```

## Physical device release gates (not yet certified)
- Upgrade an existing Play installation without losing scores, metadata, annotations, layers, bookmarks or setlists.
- Fresh install, import, annotate, close/restart, export/restore and use fully offline.
- Validate backup/restore compatibility, two-page resume (#40), large scores and extended reading (#45).
- Test the metronome/tuner and denied microphone permission.
- Test small phone and large tablet, orientation, Bluetooth page turning if applicable.
- Verify OTA check/download/restart on the beta channel, with no update served to preview or production.
- Testers should retain independent copies of their PDFs/backups and not rely on the beta as their sole performance copy.

Cloud sync acceptance: register a Google Android OAuth client for `com.jlayne246.ariascore` with the SHA-1 of the Google Play **app signing** certificate (not the upload key); add every beta tester to the OAuth test audience and confirm Drive access on a Play-installed build. The optional Inbox discovery uses the broad Drive scope, so retain explicit consent and test-only access until Google OAuth verification and privacy requirements are satisfied. Verify initial connection, permission refusal, expiry/reconnect, two-device uploads/downloads, conflict preservation, offline behavior and backup/restore reconciliation with disposable scores. Do not enable or rely on automatic syncing as a sole backup. Known issues are not presumed fixed merely because CI passes.
