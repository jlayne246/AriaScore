# AriaScore Photo Import and Music Scanning — Living Design Document

**Status:** Experimental Android native scanner integration; existing-image import verified by user on tablet; new build and physical music testing pending
**Created / last reviewed:** 2026-12-22
**Scope:** JPG/PNG import, multi-page PDF creation and camera-based music scanning
**Scheduling:** Isolated preview feasibility experiment; Practice retains its separate branch and priority.

Sections 1–12 preserve the original concept and proposed delivery boundaries; see section 13 for the current implementation. Update it as technical experiments, product decisions and device testing resolve the open questions. Proposed behavior below is not implemented behavior or a fixed release commitment.

## 1. Product intent

Allow musicians to bring photographed or printed music directly into AriaScore without first using a separate converter or scanner app.

Two entry points should converge on the existing score-import workflow:

- **Import photos:** Select existing JPG/JPEG or PNG images and combine them into one score PDF.
- **Scan music:** Photograph successive pages, review and adjust the images, then create one score PDF.

The resulting PDF should behave like an ordinary imported score in the Library, Reader, annotations, folders, setlists, backup and cloud sync. Reuse those systems rather than introducing a separate class of photo-only scores.

## 2. Scope and sequencing

| Stage | Proposed scope | Delivery boundary |
| --- | --- | --- |
| P0 — Feasibility | Inspect current import, PDF generation and native dependencies; prototype representative music pages | Establish compatibility, output quality and resource use before choosing a library |
| P1 — Import photos | Multi-select JPG/PNG, page thumbnails, reorder/remove, rotate, basic crop, preview and one multi-page PDF | Deliver a complete, useful image-import workflow |
| P2 — Scan music | Repeated camera capture, page boundaries, perspective correction, optional filters, retake and review | Prefer an established native scanning implementation |
| Later consideration | More advanced enhancement or bound-book handling, if real usage justifies it | Separate proposals with their own scope |

The feature fits the score acquisition workflow. Keep delivery bounded so it does not create several concurrent major development streams alongside [Practice](practice-system.md).

## 3. Proposed user journey

1. Open the Library's existing add/import action and choose **Import photos** or **Scan music**. Labels are provisional.
2. Select images or capture one or more pages.
3. Review page thumbnails and order; add, remove, rotate, crop or retake pages as appropriate.
4. For scans, correct the page boundary/perspective and optionally apply an available filter.
5. Preview the result at sufficient zoom to check small musical markings.
6. Enter a title, using a sensible provisional title if none is supplied. Other descriptive metadata remains optional and can be completed later.
7. Create the PDF and hand it to the existing local import/persistence workflow.
8. Show the imported Library entry and allow it to open immediately.

Use AriaScore's own components for surrounding navigation, prompts and progress. An established scanner may provide its own native capture/editor interface; investigate its customization limits before promising visual parity.

Do not block opening because composer, work or other optional metadata is missing. Preserve the destination folder or setlist context where the existing import flow supports it.

## 4. Page review and PDF behavior

- One selected or captured image becomes one PDF page, in the explicitly reviewed order.
- Normalize image orientation, including camera orientation metadata.
- Preserve aspect ratio and prevent unintended stretching, clipping, headers, footers or blank pages.
- Decide whether page dimensions follow the image or a chosen paper size after testing musical readability.
- Finalize rotation, crop, perspective and enhancement before creating the imported PDF.
- Keep source images intact during review so edits can be revised and filters reverted.
- Do not alter an existing annotated score as part of the initial feature. Replacing/reordering its PDF pages would need an explicit policy for annotations, bookmarks and page references.
- Determine whether source images are retained after successful import; temporary session retention and permanent archival are separate decisions.

## 5. Music-specific image quality

Readability takes priority over a superficially clean page.

| Concern | Proposed handling / verification |
| --- | --- |
| Faint notation | Inspect thin staff lines, ledger lines, stems, dots and accidentals after processing |
| Pencil and colored markings | Keep an original/color option; enhancement must be optional |
| Filters | Consider original/color, grayscale and document enhancement; exact controls depend on the selected implementation |
| Cleanup | Evaluate stain/shadow removal on actual scores before enabling it by default |
| Geometry | Check tilted photographs, page corners and perspective against manual correction |
| Resolution | Preserve useful notation detail without retaining needlessly large images |
| Compression | Compare output at normal reading size and zoom; avoid settings that damage small symbols |
| Bound books | Test gutter shadows and curvature, but do not promise automatic book dewarping |

Never infer that a general document scanner has been validated for sheet music. Test organ, piano and choral pages, dense engraving, older prints and handwritten annotations.

## 6. Technical direction to investigate

### Android scanner candidate

Google ML Kit Document Scanner is a candidate for P2. Its documented capabilities include capture, gallery import, cropping, rotation, page reordering, filters, JPEG/PDF output and on-device processing. Its capture/editor flow and resources are delivered through Google Play services.

This was initially a candidate. ML Kit is now selected for the experimental native Android implementation described at the end of this document.

Before adoption:

- Verify a maintained React Native bridge or assess the cost of a small native module against AriaScore's actual Expo/React Native versions.
- Check supported devices, Google Play services availability, resource-download behavior, first-use connectivity, cancellation and failure recovery.
- Evaluate base-with-filter mode against full cleanup mode using notation samples.
- Confirm which PDF/image outputs and editing controls the bridge exposes.
- Determine fallback behavior for unavailable scanning services.
- Treat a new native module as requiring a compatible native build; confirm actual runtime compatibility before considering subsequent OTA changes.

### Image-to-PDF generation

Inspect existing PDF export/generation code before adding another dependency. Compare a suitable existing generator with any native alternative using multipage, high-resolution inputs.

Expo Print is one candidate to investigate, not an implementation decision. Verify pagination, image embedding, margins, orientation and memory behavior before choosing an HTML-to-PDF route.

Keep image selection, page preparation and PDF creation separable so photo import can work independently of the camera scanner.

### Platform boundaries

Plan Android first, reflecting current device testing. Investigate an appropriate iOS scanning path separately before claiming feature parity; the Android scanner API is not itself an iOS implementation.

## 7. Persistence, performance and failure handling

- Process locally where feasible; do not require a new conversion server or account for local import.
- Use existing cloud behavior only after a score has been imported. This concept does not introduce a new Google Drive permission requirement.
- Use a temporary working area and bound memory use; avoid holding every full-resolution page in JavaScript memory simultaneously.
- Provide meaningful progress during preparation/PDF generation and prevent duplicate saves from repeated taps.
- Commit the Library record only when the final PDF is safely persisted, following existing import conventions.
- Handle cancellation, unreadable images, low storage, scanner unavailability and generation failures without leaving broken Library entries.
- Clean abandoned temporary files without deleting a successfully imported score or the user's originals.
- Verify reader load time, page turning, file size and memory on real devices, including the tablets used for AriaScore.
- Confirm generated PDFs survive backup/restore and normal cloud synchronization without creating a special parallel file lifecycle.

## 8. Initial exclusions

The first delivery does not include:

- Optical music recognition, editable notation, MusicXML extraction or playback inferred from photographs.
- Automatic musical metadata recognition.
- A custom camera/scanner engine built from scratch.
- Advanced curved-book restoration, arbitrary image editing or a standalone converter workspace.
- Post-import PDF restructuring or destructive changes to existing annotations.

Revisit these only when a concrete need justifies a separate proposal.

## 9. Acceptance checklist for eventual implementation

- [ ] One JPEG, one PNG and mixed multi-page selections import successfully.
- [ ] Reviewed page order, rotation, crop and aspect ratio match the resulting PDF.
- [ ] Notation remains readable at normal viewing size and zoom, including faint/small markings.
- [ ] Original appearance remains available during review; enhancement is optional.
- [ ] Minimal metadata permits immediate reading with a provisional title.
- [ ] The result works with annotations, folders, setlists, backup/restore and applicable cloud sync.
- [ ] Cancellation, import failure, insufficient storage and duplicate taps do not leave broken entries.
- [ ] Large image batches have acceptable memory, generation time, PDF size and reader performance.
- [ ] Camera capture, retake, filters and perspective correction are checked on physical Android devices.
- [ ] Native dependency/build requirements and platform limitations are documented.

These are future implementation checks; none are marked as completed by this concept document.

## 10. Open decisions

- Final action labels and placement within the existing add/import interface.
- Shared page-review UI versus the scanner's native editor.
- PDF generator and React Native scanner bridge.
- Exact filter set and conservative default treatment for music.
- Output dimensions, resolution/compression policy and practical batch limit.
- Temporary image retention, interrupted-session recovery and optional archival of originals.
- Unsupported-device fallback and eventual iOS behavior.
- Delivery timing relative to Practice and ongoing reliability work.

## 11. Decision log

| Date | Direction | Status |
| --- | --- | --- |
| 2026-12-17 | Preserve JPG/PNG-to-PDF import and camera music scanning as an AriaScore concept | Requested; captured |
| 2026-12-17 | Deliver photo import before scanning, sharing the existing PDF import flow | Proposed |
| 2026-12-17 | Prefer established native scanning; investigate Google ML Kit for Android | Candidate; compatibility unverified |
| 2026-12-17 | Keep enhancement optional and validate preservation of notation | Proposed quality requirement |
| 2026-12-17 | Keep advanced restoration and music recognition outside the initial scope | Proposed boundary |

Record accepted, rejected and superseded decisions here. When implementation begins, link the relevant issues/PRs and replace assumptions with measured results.

## 12. Technical references

Reviewed 2026-12-17; recheck documentation and compatibility when implementation starts.

- [Google ML Kit Document Scanner overview](https://developers.google.com/ml-kit/vision/doc-scanner)
- [Google ML Kit Android integration and output formats](https://developers.google.com/ml-kit/vision/doc-scanner/android)
- [Expo Print documentation](https://docs.expo.dev/versions/latest/sdk/print/)


## 13. Preview experiment — 2026-12-22

An isolated `feature/music-scanning` branch is based on the current Practice preview so its features remain available. The Android preview Library add action offers PDF import, photo selection and rear-camera capture. It uses the existing VisionCamera v5, Expo DocumentPicker/FileSystem and pdf-lib dependencies without adding native code. The prototype allows up to 15 pages / 45 MB of source images, manual rotation, page ordering/removal, and generates a standard image PDF with no margins or stretching. It then opens existing Metadata import. JPEG EXIF rotations are honored; mirrored orientation is rejected. Originals are not enhanced, cropped, or dewarped. Temporary session files are removed on exit. No iOS or production entry point is enabled.

This is a feasibility experiment rather than completion of P1/P2. Check capture orientation and page detail on both the Galaxy phone and tablets; validate file sizes, memory, import, cloud behavior, and cancellations. The camera outline is only a framing aid. Android preview CI must pass the native-compatibility gate before any OTA is published. A separate native scanner remains a candidate for perspective correction and filters.


## 14. Refined preview — 2026-12-22

Tablet testing confirmed single- and multi-image selection, PNG/JPEG-to-PDF workflow and the existing Metadata handoff (including a two-page score). The observed pages were imported images, not camera captures.

The review UI now uses a responsive, virtualized thumbnail grid, matching the app's theme; page navigation, rotation and removal are icon actions. A full-page inspector provides 100–300% zoom controls and panning, with previous/next navigation. The primary Create PDF button and capture controls have been restyled. The Dashboard offers the same PDF/photo/camera options from its + action as the Library. No separate Scan music dashboard tile is shown. Both + actions (and first-score empty states) use the shared anchored popover matching the Dashboard application menu, rather than a confirmation-style alert.

The experimental limits have been raised from 15 pages / 45 MB to 100 pages / 100 MB of source images. PNG decoding remains limited to 20 megapixels per page and 120 megapixels per batch. PDF images are embedded immediately so decoded data can be released before processing the next page. These are provisional memory safeguards, not a promise that the largest permissible batches will succeed on every device. Real-device testing of large batches and camera capture is still required. Crop, automatic perspective correction and filters remain separate work. The scanner has an X close control on both capture and review screens, with discard confirmation only if pages have been added; Android Back follows the same behavior. Review remains a separate action in capture mode.

Initial photo-picker cancellation now dismisses the scanner, while cancelling a subsequent picker preserves the review session. Dashboard imports mount the scanner directly so cancellation returns to the Dashboard rather than navigating through Library. Existing camera close/discard behavior is unchanged.

### Experimental image filters
Tap a page to review Original, Grayscale, Enhanced (contrast/brightness) or Black & white (high-contrast monochrome, not binary thresholding). Adjust strength, compare the original and edited image, or apply the settings to every page. Source images are never overwritten; only filtered pages are re-encoded for PDF creation. Review grid thumbnails represent the original source and show the selected filter label. Filtering is limited to 20 megapixels per page; Original retains existing import limits. Native-device performance and image quality should be evaluated in preview.

Reader Display → Page Colour provides Original, Sepia and Inverted, a persistent global display preference. These modes do not alter the PDF/export. Annotation editing temporarily shows original paper and ink; read-only dark annotations are lightened for inverted paper.

### Android native document scanning
Scan music now launches Google's on-device ML Kit Document Scanner (full mode, JPEG results), with automatic page-boundary detection, crop/perspective correction, manual capture and native review. The application receives the processed JPEGs in order, copies them to private cache, then uses the existing page review, filter and PDF workflow. Native edits are baked into those JPEGs; AriaScore's before/after control compares against the returned scan, not the pre-crop camera capture. Import photos remains separate. Cancelling the first scanner closes the session; cancelling an additional batch retains earlier pages. The basic camera remains available as a fallback (and on platforms without the module). Each batch respects the remaining 100-page/100-MB score limit. Google Play services may need to download the scanner components the first time; the actual scan runs on-device.

This changes native Android dependencies and requires a new signed preview APK with runtime `2.0.0-scanner.1`. Existing installations on `2.0.0-cloud.4` cannot receive native scanning via OTA.

### Preview refinement: preserve musical detail
Android now requests ML Kit BASE mode (capture, crop, rotation and page management without Google's optional filters/cleaning). The new native bridge exposes base, filters and full modes to JS, with base as default, so future compatible OTAs can adjust the mode. The new runtime is `2.0.0-scanner.2`.
The review defaults to full-page review with previous/next, swipe at fit zoom, rotate, reorder, remove and page-level filters; the grid toggle opens the existing multi-page overview and tapping a card returns to single-page review. The page review is in normal safe-area layout rather than an absolute overlay, and Original and filtered previews use the same decoded image and canvas background. Oversized original images use the ordinary image fallback. Enhanced and Black & white start at 55% and 50%, and the experimental Music preset uses gentler monochrome contrast (65% default). Grid thumbnails continue to show the original source and the selected filter label, avoiding full-resolution filter decode for dozens of pages. Adaptive illumination/shadow correction and testing with bound hymnals remain open.

## 15. Scanner V2, phase I — capture-first preview

The experimental `feature/scanner-v2` branch uses AriaScore's existing VisionCamera integration as the default Scan music entry point. Batch is the default; Single returns to review after each photo. Batch stays in capture, with Undo for the latest camera capture, latest thumbnail, total page count and explicit Review. Flash and bounded zoom are available where the camera supports them. Import photos and the native document scanner are available in the capture screen; a successful native batch returns to review and cancellation preserves the ongoing session. Retake replaces the selected page in-place only after successful capture and validation, and cancelling a retake retains the original. Closing a nonempty scan session requires discard confirmation. If the only captured page is deleted in review, capture reopens.

Crop/perspective correction, live edge detection and automatic capture are clearly marked Coming soon; the framing outline is not a detection result. Monochrome filters now stay monochrome at every strength, including zero (grayscale baseline), in preview and export; adaptive thresholding and shadow removal are next-phase work. The native scanner is still an alternative with automatic cropping. No native dependency or runtime changes are included; the Android preview OTA compatibility guard remains mandatory. Production channels are unaffected. Test the camera and flash/zoom on a physical phone/tablet, especially cancellation, rapid capture, retake at page/byte limits and PDF export.

### Scanner V2 camera-start hotfix

Device testing exposed CameraX rejecting a zoom operation during startup. The scanner no longer passes a declarative zoom prop, which caused the library to set the value before streaming. Zoom buttons use the current controller only after preview frames begin, and serialize operations. Lifecycle cancellation is handled without a raw native stack-trace alert; genuine camera errors show a short recovery message. Android preview uses the compatible TextureView mode and bounded camera layout so the toolbar and header remain outside the preview layer. Verify on a physical Android tablet, including reopening, switching to native scanner and returning, background/foreground, and pressing zoom immediately after launch.

### Scanner V2 capture appearance

The custom camera chrome now uses the application's resolved theme tokens (background, text, accent, selected and disabled surfaces). The viewfinder displays untinted camera pixels against a neutral backing, with a non-cropping preview and unobtrusive corner guides. Flash and zoom are grouped in a compact toolbar; the centered capture panel includes a prominent themed shutter, latest capture and numbered Review badge, Single/Batch selection, import/native fallback and disabled Coming soon controls. The capture panel moves beside the viewfinder on short landscape screens. The camera-start lifecycle fix remains in place; physical-device visual and orientation checks are still required.

### Filtered grid thumbnails

Grid review now displays each page with its chosen filter and strength, rather than showing an unfiltered source with an edited label. Original pages use the native image view; processed thumbnails are generated serially on surfaces capped at 480 pixels on the long edge, preserving EXIF orientation and manual rotation. A bounded per-session cache avoids repeatedly rendering the same filtered thumbnail; the source photographs and PDF quality are unchanged. A fixed filter-label row (including Original) aligns all page-card controls. Physical-device visual verification remains pending.


### Scanner V2 phases II and III — four-corner correction and auto detection

Phase II provides non-destructive four-corner manual crop and projective correction. The source photograph is kept until the session ends; grid previews, page review and PDF export share the crop geometry and filters.

Phase III keeps the shutter entirely manual (in both Single and Batch mode). Auto detect is on by default for each scanner session and can be switched off. On Android, the compatible camera preview is sampled approximately twice a second using existing VisionCamera/Nitro Image APIs. A small grayscale segmentation pass estimates a conservative quadrilateral; a similar result across two samples is required before drawing the live outline. The actual captured JPEG is independently analysed with its own EXIF orientation and resolution before setting an editable crop. Neither a missing outline nor failed detection blocks the shutter; an uncertain or failed crop retains the full original. Oversized source images remain uncropped by automatic detection. The native scanner and photo import remain unchanged.

VisionCamera's preview snapshot API is Android-only; iOS uses captured-photo detection without the live outline for now. No native runtime change is needed for this implementation. Test Android preview alignment, detection latency, camera interruptions and retakes on physical devices. The heuristic is intended initially for pale paper on a contrasting background, not curved books, heavily shadowed paper or low-contrast/complex backgrounds. Automatic capture and its placeholder are removed from the roadmap; subsequent phases prioritize adaptive filters, shadow removal and book-page dewarping.


### Scanner V2 review-navigation and adjacent-page refinement

Single-page review now uses the existing native horizontal pager. Both arrow sets navigate; reordering remains in grid view. Swiping at fit zoom keeps selected page identity, crop and filter controls aligned; zoomed pages pan instead of turning. Only the current and immediately adjacent page images are mounted. Camera captures are copied into independent cache files before the next capture, and processed review images use separate temporary JPEG files with unique source identities. Source files and processed preview files are deleted when no longer needed. Review preview resolution is capped at 1800 pixels on the long edge; PDF export retains the existing full-resolution rendering.

For bound or stapled scores, detection also searches for a sustained, approximately vertical luminance valley with paper on both sides. If the centre of the camera view is clearly on one side of that visible crease, the detector isolates that leaf and checks its other three edges. A centred spine, clipped target page or insufficient crease evidence does not force a single-leaf crop. This is not full book dewarping; a faint or invisible join can still require manual corners. Real-device testing with bound, curled and annotated music is needed.


### Low-contrast book folds

Testing with a photographed stapled score revealed that the fold can be a weak directional shading step rather than a dark valley. The fallback now requires consistent luminance direction across much of the fold plus independently observed top and bottom contour junctions. The existing quadrilateral validation still checks the remaining edges. Local testing against the supplied photograph at 256- and 480-pixel analysis resolutions recovered the intended leaf; synthetic fixtures cover both sides, shallow folds without contour junctions, and contour steps without crease evidence. The user's photograph is not included in the repository. Physical-device evaluation is still required.
