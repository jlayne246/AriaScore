# Editable hairpins and standard symbol expansion

Feature branch baseline: development (88c2389ec66a02bb8f2bc661c91b1d4257271d18).
This is a first isolated iteration. No OTA or build was requested.

- New crescendo and diminuendo symbols use an optional normalized horizontal length on the existing symbol annotation type. Place a symbol normally and select it; drag either blue endpoint to adjust its length, preserving the opposite edge, opening height and stroke weight. The existing size setting controls opening for stretchable hairpins. A default length is supplied at placement. Existing fixed Bravura stamps without length remain fixed. Changing the glyph of a selected object clears irrelevant length or creates it for a newly selected hairpin.
- Shared geometry is used by the annotation object layer and PDF export to keep shape orientation and proportions consistent. Existing layer/undo/redo/repository pathways are used; optional length is validated in backup records. No new dependencies, native modules, database migrations or fonts.
- Added 19 independent musical symbols (breve, semibreve, stem-up/down notes through 64th, augmentation dot and additional rests), for 125 total. Generated paths use the repository's existing SIL OFL Bravura font. Existing glyph paths preserved exactly. SMuFL mapping references: https://www.w3.org/2019/03/smufl13/tables/individual-notes.html and https://www.w3.org/2019/03/smufl13/tables/rests.html.

## Verification
Standalone Node geometry, backup validation, legacy compatibility and catalogue/path checks passed against downloaded source. Added Jest geometry/backup regression and PDF export smoke tests. Full project Jest, TypeScript compile, device rendering, sync/restore and PDF visual validation not run in this workspace (no complete checkout/installed dependencies). Verify on preview only first.

### Device checklist
- Place crescendo/diminuendo using tap and palette drag/drop. Select and drag each endpoint separately; move by centre, adjust opening, colour, opacity. Test short and near-edge lengths.
- Undo/redo, duplicate, erase object, locked/hidden layer, reopen score; preserve existing fixed stamps. Test portrait/landscape, zoom, two-page and cropped PDF.
- Inspect exported score and setlist PDFs; backup restore and cloud sync in a controlled test. Do not OTA before regression testing; older app versions may read stretchable annotations as fixed legacy stamps.
- Future direct press-drag placement, slurs/ties/shapes, stepped width and advanced staff primitives are deferred; favourites/recent symbols already exist.
