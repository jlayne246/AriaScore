# AriaScore cloud library and synchronisation

Status: living implementation plan; foundation only (16 December 2026).
Branch: feature/cloud-sync. Google Drive first, provider-independent core.

## Purpose and non-goals

A real multi-device cloud library, not merely a ZIP uploaded remotely. A device with no local library should be able to discover an existing cloud library, browse its catalogue, download a score on demand and continue editing offline. Changes made offline propagate when connected. The local app remains fully functional without an account or internet; cloud is opt-in. No AriaScore-hosted identity service, database, object storage, proxy or subscription. No paid tier, billing fallback, or required storage purchase. If free space or API limits are exhausted, pause transfers, explain the issue and preserve local changes. The user can choose selective sync or free space. Existing distribution costs are separate. Recheck provider policies before release.

## Provider choice and cost guardrails

Use direct Google Drive REST API calls from the device to the user's own account. Personal accounts currently have up to 15 GB shared with other Google services; actual available space must be queried, never assumed. Keep the Google Cloud project on the no-cost Standard Tier; do not activate Scaled Tier or implement automatic billing upgrades. As of December 2026, Google's published April 2027 enforcement throttles Standard Tier usage; shared project request limits still constrain scale even though storage is per user. Use Drive REST, not MCP. Back off on rate limits, respect Retry-After, distinguish storage-full from throttling and avoid polling. Alternatives (OneDrive, Dropbox, WebDAV, iCloud) are optional future adapters, not MVP requirements.

Use least-privilege drive.file scope, with a visible app-created folder; never request full Drive access merely to simplify discovery. Validate cross-device access to app-created files for the same account and OAuth project across platform/preview/production clients. Discover the library by provider IDs and app properties, not names alone (Drive permits duplicate names); if multiple roots exist, require explicit reconciliation. Do not treat arbitrary user-edited files as valid protocol objects.

References:
- https://developers.google.com/workspace/guides/quota-usage-tiers
- https://developers.google.com/workspace/drive/api/guides/quotas
- https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- https://developers.google.com/workspace/drive/api/guides/manage-changes
- https://developers.google.com/workspace/drive/api/guides/manage-uploads
- https://support.google.com/googleapi/answer/6158849
- https://docs.expo.dev/guides/authentication/

## Existing repository and boundaries

The application is Expo SDK 58 / React Native 0.88 on development. Existing SQLite services (utils/database.ts), backup services (src/services/backup), annotation repository (src/services/annotations) and expo-file-system/crypto are available. Tables for music, metadata, labels, setlists, nested setlist folders, memberships, entries, bookmarks, reader and setlist settings use local integer keys or local references. Existing annotations include stable-looking object IDs, layer IDs and timestamps; verify actual generation and scope before using across devices. Existing backup integrity and annotation recovery tests are valuable precedents. Do not directly sync SQLite files, WAL, local URIs or cached page renderings. Preserve old backup import formats.

## Data model and durable protocol (proposed)

Keep existing local IDs and add stable UUID mappings through transactional, idempotent migrations. Map references at boundaries, never use a local row ID as a remote identity. Assign a library ID and per-installation device ID; partition all sync state by account/provider/library. Preserve IDs in future backup formats and import them safely. Independent local imports of the same PDF may remain separate logical scores (content deduplication is not entity merging).

Model an immutable, versioned revision for each logical entity, with entity kind/ID, unique revision ID, parent revision IDs, originating device ID, schema version, and value or tombstone. Parents express causality, not wall-clock times. Concurrent heads are conflicts until a merge revision names all resolved parents. No automatic last-write-wins. The initial TypeScript revision model and head resolver are deliberately conservative: missing parents, cycles, duplicates and mixed entities fail closed. Later ingest must deduplicate identical replayed revisions and quarantine divergent duplicate IDs. Persist checkpoint, downloaded revision index, outbox, conflict records and retry state transactionally with local changes where possible. Annotation storage may require a durable journal across databases. Never advance a remote cursor until all work for that page is durably recorded; replay must be safe.

Separate immutable PDF bytes (SHA-256 content address) from score entities. Upload and verify content before publishing revisions referencing it. Stream or chunk large files, use resumable transfers where appropriate, verify bytes before atomic promotion from temporary storage. Use original PDF bytes, not rendered or annotated export PDFs. Avoid whole-file base64 for large documents.

Proposed visible folder:
- AriaScore / library root (versioned library descriptor and ID)
- Scores / content-addressed original PDF blobs
- Revisions / immutable entity revisions, initially individual objects; later batching/checkpoints for quota efficiency
- Backups / independent recoverable archives or versioned snapshots
- Optional checkpoint/index objects as rebuildable accelerators, never a mutable singleton that can erase concurrent writes.

Drive file names are not unique. Investigate pre-generated Drive IDs for retry-safe creates, appProperties, changes cursors, pagination, multipart/resumable uploads, integrity and duplicate logical object detection. Do not assume conditional writes or atomic compare-and-swap exist on every provider. Initial protocol avoids correctness dependence on overwriting one mutable manifest; concurrent publishing must be safe. Bootstrap should capture a changes start token before enumeration and replay from it, handling invalid/expired cursors by safe rescan. No garbage collection until retained backups, references, device acknowledgements and tombstone safety are proven. Design bounded compaction before broad release to avoid indefinite quota growth.

## Sync policy

Default sync: library metadata, labels, folder hierarchy, setlists (including repeated score entries, notes, page ranges, order), favourites, bookmarks, original scores and vector annotations (strokes, objects, links, layers, z-order, visibility/lock as appropriate). Validate dependency order and references. Reader position and setlist progress opt-in; device-specific display, stylus/palm rejection, audio output, camera and accessibility preferences stay local unless explicitly portable. Future practice system: history, ratings, spaced repetition, practice goals, per-piece settings. Review linked score audio and attachments for optional separately hashed sync. Exclude thumbnails, temporary files, caches and credentials.

Merge independent entities automatically. Three-way field merges only after domain-specific validation. Annotation operations merge distinct stable object IDs; conflicting edits or deletion vs edit preserve both revisions. Layer and setlist ordering require explicit sequence merge or conflict resolution, not timestamp wins. Folder cycles, deleted parents and dangling links need validation. Deletion tombstones must propagate without resurrecting stale objects; remote disappearance is not an authorised tombstone. Conflict resolution publishes a new revision referencing the competing heads. Do not change an open score or interrupt a performance; stage incoming edits and apply safely after leaving the reader or explicit refresh.

## Device lifecycle and UI

Cloud & Sync settings: connect, disconnect, last successful sync, pending work, errors, storage quota, manual sync, automatic sync, Wi-Fi-only score transfers, backup retention and restore. Distinguish local-only, cloud-only, downloaded/offline, pending, unavailable and conflict states. Browse cloud-only scores from the local catalogue with no misleading local URI; modify the schema and reader guard before enabling this. Download on demand, pin individual scores/folders/setlists for offline use, verify all required files for performance. Evict only verified synced bytes that are neither pinned nor in use. Separate remove download from delete everywhere. On account switch, never leak or silently merge another library. First connect offers upload local, adopt remote, or explicit merge with preview and backup. Disconnect preserves local data and pending edits, clears credentials and isolates old account state.

Trigger sync on foreground, app launch, debounced meaningful changes and manual request; use bounded batches, a single in-flight worker per library, retries with jitter, and explicit cancellation. Background execution is opportunistic, not guaranteed. Respect network/OS constraints and do not add continuous polling or paid notification infrastructure.

## Backup is independent

Reuse existing validated backup format and staged restore/recovery, not the live sync database. A cloud backup is a point-in-time recoverable copy that survives synced deletions. Offer manual backup first, optional scheduled foreground/opportunistic backups later, size/quota check, explicit restore preview and bounded configurable retention (never silently delete the sole good snapshot). Full ZIP backups can duplicate PDFs, so keep a small retention limit and consider content-addressed snapshots only with proven restore integrity. No credentials in archives. Do not restore a backup over a live synced library without explicit pause and reconciliation; avoid propagating mass deletions. Keep local export available.

## Authentication and build boundary

The current app declares expo-linking, expo-crypto, expo-file-system, expo-sqlite and AsyncStorage but not expo-auth-session, expo-web-browser or expo-secure-store as direct dependencies. The provider-independent core, database migrations, domain adapters and Drive REST transport can be developed with existing modules and injected authentication. Do not ship a fake connect action or store tokens in SQLite/AsyncStorage. Real Google authorisation likely requires a new native preview build: choose supported platform SDK/account authorisation (Android Google Identity authorization with Drive scope; iOS supported Google OAuth/SDK); confirm package identifiers, SHA fingerprints, redirect rules and secure credential handling. Generic custom URI OAuth is not automatically supported on Android. Use system browser/native consent, least scope, no embedded client secret or hosted token proxy, secure OS storage if credentials need persistence, account revoke/disconnect. Validate token expiry, cancelled consent, test-mode limitations, production verification and multi-device authorisation. Configure separate clients as needed in one project; client IDs are public, no secrets in source. If native dependencies/config are added, bump runtimeVersion and update native config consistently, build and test preview, then OTA only for compatible changes. No native build or OTA is required for the initial isolated foundation.

## Milestones and acceptance gates

1. Foundation (started): provider and revision contracts, pure conflict/head logic with regression tests. No database migration, UI, credentials, network or deployment.
2. Identity/outbox and local adapter: transactional stable IDs, migration/backfill tests, durable queue, mock provider, offline replay, crash/restart and account isolation. Test two independently populated devices with colliding integer IDs.
3. Drive integration spike: verify OAuth and project Standard Tier, least scope, root discovery and cross-platform access, secure credentials; native build if needed. REST pagination, error classification, resumable upload and downloads. No write access to existing user files without explicit consent.
4. Cloud backup: opt-in upload/download, integrity, retention, storage-full and interrupted-restore tests.
5. Live cloud catalogue: bootstrap, metadata/domain dependencies, incremental PDF transfer, verified downloads and idempotent reconnect. Test concurrent first connect, duplicate objects and expired cursor.
6. Annotations and ordering: vector round-trip, distinct additions, concurrent edit/delete, clear-page/score semantics, layer order, duplicate entries, conflict UI and recovery tests.
7. Offline and storage UX: cloud-only catalogue, pinning, eviction, performance safety, migration/upgrade, quota pressure, large files and interrupted transfer.
8. Practice sync and optional providers after core protocol stability.

Release gate: two real devices on one account, no app-hosted infrastructure, no billing upgrades, no data loss on interrupted transfers or competing edits, explicit conflicts, local use without network, no secrets in logs, tested restore and account switching. Do not auto-publish any foundation branch. Record decisions and progress here as the architecture evolves.

## Foundation progress — second commit

Implemented isolated opt-in SQLite identity migration for score, label, setlist, folder, entry and bookmark rows; existing integer keys are preserved. Backfill and triggers allocate UUIDs; re-running the migration preserves existing identity. Metadata and progress use owner identity; composite relationships and annotation identity remain future adapter work. Existing restores may explicitly reuse IDs or rebuild tables, so the migration is NOT invoked on application startup yet. Before activation, audit restore/reset and ensure cloud IDs survive compatible backups or require explicit reconciliation; clear/isolate stale outbox state safely. Test actual application SQLite and migrations, not only minimal schema fixtures.

Added scoped persistent revision outbox with FIFO batches, canonical payload replay checks and acknowledgement history. Enqueue can share the caller's domain transaction; actual mutation paths are not connected. No retry timer, remote checkpoint, compaction, token storage or worker yet. Added in-memory shared cloud provider for deterministic simulated device transport, quota, offline/retry, paging and immutable writes. It is not a real provider or a complete sync engine. Tests use Node SQLite, matching existing repository test infrastructure; service recreation tests do not yet prove file-backed process restart. Next: runtime wire validation, bootstrap listing contract, local domain adapters, durable checkpoints, restore/reset coordination and a simulated pull/push worker before real account connection. Keep this branch isolated; no native changes or deployment.

## Foundation progress — third commit

Added revision wire validation (bounded JSON, protocol version, identity, operation and payload envelope), a durable scoped revision journal, bootstrap/change checkpoints, transport-removal records and an isolated push/pull worker. New devices enumerate existing remote objects after capturing a start cursor, then replay subsequent changes. The worker commits each page and checkpoint in a single transaction, acknowledges uploads only after successful immutable publication, retains all conflicting heads and never interprets file disappearance as a logical deletion. Explicit rescan keeps local history. Invalid revisions stop the page without advancing; a future quarantine/recovery UI must handle blocked pages and expired provider cursors.

The worker uses injected temporary-file I/O and the memory provider, no production filesystem or Google credentials. Tests simulate two devices converging concurrent offline edits, bounded bootstrap/replay, lost upload responses, malformed wire data, removals and concurrent-worker protection. This is revision-level sync only: score bytes, domain adapters, dependency checks, conflict presentation, reset/restore lifecycle coordination, account switching, backoff, cancellation, real file-backed crash tests and provider-specific pagination/consistency still need work. Domain mutations and UI remain untouched. Native build not needed.

## Foundation progress — Google Drive transport

Added a Drive v3 REST client/provider, explicit root discovery/creation, scoped file enumeration and changes feed, quota query, pre-generated ID ledger, resumable upload initiation, checksum verification and scoped downloads. Media transfer and OAuth are injected; no credentials, new dependencies, billing settings or native changes. Mocked REST tests cover retry, integrity, scope filtering and session URL checks. The provider uses a flat app-owned folder during the transport spike; folder subdivision can be introduced later without changing the revision protocol. Cross-device duplicate logical keys may still produce different physical IDs; reconciliation/deduplication is required before broad release. A single generated ID survives local retry via the ledger. Real API behavior, availability of SHA-256 checksums, resumable session recovery, rate-limit scheduling and native media I/O remain to be validated. No destructive live catalogue integration.

### Manual OAuth setup gate

Use a Google Cloud project dedicated to AriaScore; enable Google Drive API, keep the no-cost quota tier, do not enable paid scaling. Configure Google Auth Platform branding, External audience/testing and test Google accounts. Register Android OAuth clients for com.jlayne246.ariascore.preview and the exact SHA-1 of the certificate that signs the installed EAS preview APK; separate dev/production clients later, in the same project. Register iOS clients when needed. Use only drive.file (plus minimal identity scopes if needed to identify account); do not request unrestricted Drive access. Android supported authorization API: https://developers.google.com/identity/authorization/overview . Client IDs are public configuration, never put client secrets or access tokens in source/chat. Verify actual account access, root discovery across devices and quota policy before allowing writes to real user libraries. A native authorization implementation and build are still needed; no new build has been requested here.

### Score media and device I/O

Added Expo SDK 58 file digest and native raw-byte upload/download adapters, unique temporary paths and bounded revision reads. Added a content-addressed score blob service with SHA-256/size validation and verified temporary downloads; publishing bytes precedes revision publication. Simulated transfer tests exercise deduplication, corruption cleanup and offline failures. No application catalogue writes yet: a domain adapter must promote verified files into managed storage, validate metadata, preserve UUIDs, handle missing content, and coordinate backup/reset. Resumable session initiation currently retries whole byte transfers rather than continuing from a recorded partial offset.

### First real-device test (after OAuth setup)

1. Create a dedicated Google Cloud project, enable Drive API, configure External testing and add your test account. Use the preview package and the SHA-1 of the EAS preview signing certificate (not the local debug certificate unless testing that exact build). Keep the project on the no-cost tier.
2. Register Android OAuth client; retain the public client ID and project identifier. Do not share private signing keys, secrets or tokens. If using the same project as other apps, verify client/project isolation and consent branding before proceeding.
3. Implement the supported native Android authorization bridge, with account identification and drive.file consent. No generic custom URI redirect flow on Android. Use in-memory access tokens and OS-supported account authorization/renewal. Bump native runtime when introducing bridge/dependency changes and test a new preview APK.
4. In an explicitly isolated smoke-test folder and local database, query quota, discover/create test root, upload a synthetic revision and a small non-sensitive PDF, download and verify hashes, retry after disconnect, then connect a second device and verify bootstrap. Do not upload actual library or enable live writes until that succeeds. A diagnostic UI must clearly distinguish test data from live data.
5. Only after the real transport is validated, wire the score/metadata domain adapters and cloud-only catalogue, account switching and backup/reset protection, before allowing normal sync. No automatic deletion of Drive data.

Current gate: manual OAuth configuration and native authorization integration. The cloud branch is not merged; no OTA or native build was triggered.

### Android preview authorization and diagnostics

Google Cloud project: ariascore-cloud. Android preview client: 1050013111376-lsa133nr9gru07i3gsgtsbs5o1rgp4vc.apps.googleusercontent.com. Registered package: com.jlayne246.ariascore.preview. The native Google Identity authorization request uses package/signing certificate identity and drive.file; no client secret, web server, refresh token or persisted access token. Android-only local Expo module uses Play Services Auth 21.6.0. Runtime bumped to 2.0.0-cloud.1 across committed configs, because the native binary must include the new module.

Preview Settings > Cloud & Sync (Experimental) > Connect Google Drive & run test. Consent precedes any write. Diagnostics use a distinct appProperties root marker, folder named AriaScore Cloud Diagnostics, and separate SQLite database. They generate a synthetic PDF, publish and download it with checksum verification, then exchange synthetic revisions; do not access normal music data. Each run creates a new synthetic revision, so use only for bounded testing. Second device on same Google account should show an increased known synthetic score count. Account selection/refresh, live library integration, annotation sync, conflict UI, background execution, full multi-device PDF download, and production verification remain future work. No iOS OAuth support yet.

Signed preview build must use the exact certificate registered in Google Cloud. From ariascore on feature/cloud-sync: npx eas-cli build --platform android --profile preview. Existing CI workflow deployment only allows selected branches, so use manual EAS command for this isolated feature branch. Do not merge or publish OTA until native validation and device testing pass.

## Device transport validation and first live catalogue slice

16 December 2026: both Android devices passed real Drive diagnostics, second device discovered two synthetic score revisions and verified the previously uploaded PDF. Runtime stays 2.0.0-cloud.1; no new native dependencies.

Preview Cloud & Sync now offers persistent opt-in account/root association (no stored credentials), foreground reauthorization, quota, manual refresh, per-score upload of actual PDF and metadata/favourite, a separately browsable remote catalogue, on-demand verified import into managed storage, and safe metadata-only updates. Existing local rows retain integer keys and get cloud UUIDs on explicit connection. Cloud journals and baselines are scoped to account/root. No bulk upload, automatic mutation, remote deletion, PDF replacement, or annotation changes. Disconnect preserves local data and cloud objects; reconnection only to the same root/account for now. If local and remote changes diverge, preserve both and block overwrite; show conflicts and unavailable items. Missing remote heads do not delete local data. Backup/reset currently do not preserve cloud UUIDs, so older restore may create new local identities; do not perform live sync after restore until reconciliation is implemented. A restored score is not automatically uploaded. Explicit selected-score transfer is the test boundary. Pending: automatic changes capture, full lifecycle/backup identity preservation, labels/folders/setlists/bookmarks/annotations, conflict resolution UI, account switching, offline pin/evict and cloud-only reader integration. Do not treat this as production-ready sync.

### Manual annotations and bookmarks

Score supplements now use distinct revision entities bound to the original PDF SHA-256. Vector strokes, text, links, symbols and layer order are validated with the existing annotation backup validator; bookmarks preserve stable UUIDs and page references. Explicit publish/retrieve actions require the score on device and identical PDF bytes. Whole-document conflicts are retained, not merged automatically. Retrieval only updates unchanged/empty local collections, with compare-and-replace serialized in the annotation writer queue and transactional bookmark application. Annotation database and library baseline are separate; an interrupted apply can be retried if the current document already matches. No destructive auto-sync. Existing backup replacement/reset is blocked while the cloud binding is enabled; disconnect first. Restored older backups do not carry cloud identity; reconcile manually before re-uploading. Future: fine-grained annotation merges, full cross-database lifecycle journal, labels, setlists/folders, conflict resolution, account switching and automatic scheduling.

### Manual setlist and folder transfer

Selected setlists can be published once all referenced scores have cloud revisions. Portable entries retain stable IDs, repeated score occurrences, order, titles, notes and page ranges. Included folder ancestors are topologically validated and membership identities preserved. New cloud setlists can be imported transactionally once all referenced scores are downloaded; existing folders must match UUID/name/parent or the operation fails closed. Existing setlist replacements, independent empty folders, folder renames/moves, progress, labels and fine-grained concurrent edits remain deferred. No automatic deletes or replacement of existing setlists. Test same-named independently created setlists and folder collisions before broader rollout.

### Labels and score conflict selection

Manual score label publication/retrieval preserves shared label UUIDs and colour, and transactional membership changes; label name/identity collisions or competing label edits fail closed. Unused local labels are never deleted. Score conflict UI lists non-deleted competing versions and can publish an explicit reconciliation revision with all current heads as parents. This retains historical revisions and does not automatically overwrite local scores; unresolved local edits/PDF replacement still block applying remote data. Annotation, bookmark, label and setlist conflicts are detected but their full merge/selection UI remains pending.

### Device test correction: edited score titles

Device testing confirmed composer updates while title edits did not propagate. The metadata editor previously saved music_metadata.title without updating music.title, and cloud reads used only the base title. Cloud publication and local selection now prefer nonblank metadata titles (including legacy edits), falling back to the base title; new metadata saves update both columns in the same transaction and invalidate the catalogue cache. Re-publish the renamed score from the originating device and retrieve its new metadata revision on the other device. The PDF blob is unchanged. No native changes.

### Unified Library screen

Score transfer controls move from the split Settings lists into the existing Library. Local rows and cached cloud heads are joined by stable cloud identity, never title or filename. Cloud-only rows have no local integer ID or URI and cannot invoke local edit, export, favourite or delete actions; tapping downloads and verifies the PDF before opening Reader. Search, sort, category filtering, alphabet navigation and availability filters share the normal catalogue pipeline. The offline journal is read on Library entry, without network authorization or writes; explicit refresh exchanges revisions. Local score menus expose manual publish/retrieve, supplements and conflict selection. "Cloud copy" does not assert unsaved edits are synchronized. Settings retains connection and quota controls and temporarily retains setlist transfer UI until the Setlists screen is integrated. No automatic uploads, cloud deletions, background scheduling or native changes.

### Integrated Setlists browser

Cloud-only setlists appear in the existing browser, All Setlists and search. Folder paths use UUIDs and match local folders by identity; cloud-only folders are read-only virtual navigation nodes, never used in local mutations or selection. Local setlist cards show cloud state and contextual publish actions. Explicit setlist upload includes missing referenced scores; download includes missing PDFs with checksum validation, then atomically imports the setlist, repeated entries, notes, page ranges and folder memberships. Completed score transfers are retained on a later setlist failure; retry does not retransfer existing scores. No overwrite of existing local scores/setlists. Updates to existing setlists and independent empty cloud folders remain deferred; conflict status is visible. Settings now contains only connection/usage/refresh controls and diagnostics. No native changes.
