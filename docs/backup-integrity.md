# AriaScore backup and restore integrity

Version 3 retains the ZIP-based `.ariascore` layout. `library.json` includes each score's favourite flag and structured vector annotation records keyed by the original music ID. Each record carries its SQLite update timestamp and its strokes, including their IDs, page indices, points, pressure, colours, opacity, widths, and timestamps. The manifest counts annotated scores, strokes, and favourites. Annotation rows with no score in the source library are excluded and listed by music ID. An annotation read or validation error stops export. A backup with missing PDFs is marked incomplete and cannot replace a library.

Version 2 archives require an explicit confirmation after selection. They restore scores with missing favourite flags as non-favourites. A confirmed replacement clears previous annotations because music IDs may refer to different scores in the restored library. A v3 archive must carry its annotation collection, which may be empty. Malformed annotation records and unsupported versions fail before replacement. Valid annotation records without a restored score generate warnings and are skipped.

## Recovery across SQLite and PDF storage

Restore validates the archive, stages each PDF under a fresh managed filename, and then attempts both database updates. Within the library transaction, restore stages the new annotations and copies the original rows to a recovery table in the annotation database. Both annotation changes commit together. The library transaction then commits the new library with a matching operation token. Existing managed PDFs become eligible for cleanup after both commits succeed.

The databases and filesystem do not share an atomic transaction. On a failed library commit, recovery compares the tokens and reinstates the previous annotation rows. Startup repeats this process if the app was interrupted or the immediate recovery failed. If the token matches, recovery keeps the new annotations and clears the journal. The app gates annotation access while recovery is pending. Recovery depends on the SQLite databases and their journals remaining readable. An interruption or cleanup failure can leave unreferenced staged or replaced PDFs on disk. The restore never overwrites an existing PDF in place.

## Persistent data audit

| Data | Backup coverage |
| --- | --- |
| Standalone score reading position | Omitted. AsyncStorage keys use the old PDF URI, which changes after restore. |
| Global appearance preference | Omitted. The theme preference lives in AsyncStorage. |
| Score notes | The reader displays an optional notes field. No note persistence or editing path was found. |
| Recently opened scores and setlists | Included via score and setlist `lastOpenedAt`. |
| Reader settings and setlist progress | SQLite global reader settings, per-score and per-setlist overrides, and setlist progress are included. |
| Face-gesture calibration and backup history | Omitted. Both live in AsyncStorage. Annotation toolbar choices are currently in memory. |

## Manual verification on a disposable library

- Create several scores with different PDFs. Make one a favourite. Add pen and highlighter strokes across pages using different colours, widths and opacity. Add a bookmark, label, setlist excerpt, setlist progress and reader overrides.
- Save a v3 backup. Verify the displayed annotation and favourite counts. On a test installation, restore it and verify score associations, stroke placement and appearance, favourites, and the related library data. Restore it again and check for duplicate strokes.
- Save a stroke and start a backup immediately after returning from the reader. Restore it and verify the saved stroke is present.
- Restore a v3 backup with an empty annotation collection. Verify that the replacement has no annotations and shows zero counts.
- Select a genuine v2 backup. Cancel the legacy warning and verify the test library is unchanged. Select it again and confirm replacement. Verify that no previous strokes appear on the imported scores, including scores that reuse an ID, and that all scores are non-favourites.
- In copies of test archives, remove a PDF, corrupt a stroke, and change the manifest version to an unsupported version. Confirm each fails before replacement and that existing annotations and PDFs still open. An orphan annotation should be skipped and reported.
- With a development build and disposable data, inject a failure during annotation staging, then interrupt a separate restore between the annotation commit and the library commit. Relaunch and verify the previous library, annotation rows, and PDFs still match. Interrupt after the library commit and verify the replacement survives startup recovery.
- Check the backup and restore dialogs in both light and dark themes.
