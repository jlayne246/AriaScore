# Annotation library expansion — phase 2

Status: implementation candidate; device testing pending.

## Catalogue

248 Bravura-based stamps (123 new over phase 1) and 24 new editable musical spans, 272 total. Existing glyph IDs and paths remain compatible. The new standard entries use SMuFL code points and the existing bundled Bravura font, not MobileSheets assets. Categories for time signatures/tuplets, octaves, barlines/tremolos, guitar/string marks, extendable markings and staves keep the browser organised.

The 24 spans are:
- Slur and tie, above or below (4).
- Straight and wavy glissando, ascending or descending (4).
- Trill extension (1).
- 8va, 8vb, 15ma and 15mb extension lines (4).
- First ending closed and second ending open (2).
- Sustain pedal line (1).
- Vertical arpeggio (1).
- Single line, four-line chant, plain five-line, treble, bass, alto and grand staff (7).

## Editing contract

A new adjustable marking remains a symbol annotation. Its optional `spanLength` is normalized to displayed page width for horizontal spans and displayed page height for the vertical arpeggio. The two handles move one endpoint and preserve the opposite endpoint. Size adjusts curve rise, staff spacing, wave detail, or other cross-axis dimensions independently of length, within page bounds. Colour, opacity, selection, layers, move, erase, favourites, undo and redo are inherited from symbol annotations.

The staff is a vector annotation over an existing PDF page, not a new page or semantic score object. Additional notes and clefs can be placed as ordinary stamps. The grand staff includes treble/bass clefs and brace; there is no note snapping or playback. Slur/tie endpoint slope is not yet independently adjustable, and the glissando has a fixed rise or fall direction with adjustable detail. The ending presets have fixed numerals; additional numbered endings and brace variants are future extensions.

Existing `hairpinLength` semantics are unchanged. New geometry is shared between reader and annotated PDF paths; vector overlays use Bravura marks for clefs, octave signs, trill prefix and ending numeral. Backup validation accepts finite normalized span lengths, rejects incorrect glyph combinations, and continues to accept legacy symbols. Existing annotation repository stays JSON-based, with no schema or native changes. Older clients may not render newly added symbols correctly.

## Verification

- Added catalogue, geometry, backup, resize, and annotated PDF tests.
- Local Node checks verify finite points at page corners for every type and extreme lengths, stable IDs and generated outlines, independent resizing, and serialized backup validation.
- Full TypeScript/Jest/Android/iOS bundle validation is performed by GitHub Actions; visual inspection on a real device is required before release.

## Deferred

Configurable multi-number volta, independently tilted endpoints, shaped/tapered slurs, editable fretboard grids, boxed rehearsal stamps and Fine, chord builder, full jazz/percussion collections, custom stamps and MobileSheets source-ID mapping. These do not block ordinary classical use.

## Reference

SMuFL specification: https://smufl.formats.music/latest/
Bundled Bravura (SIL Open Font License) provides original glyph outlines for the catalogue. New stretchable markings and staffs are computed from independent geometry, not reproduced from competitor screenshots.
