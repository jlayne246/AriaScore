
import json
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = Path(__file__).resolve().parent.parent

FONT_PATH = ROOT / "assets/fonts/Bravura.otf"

OUTPUT_PATH = (
    ROOT
    / "src/services/annotations/musicalGlyphPaths.ts"
)

import re

SYMBOLS_PATH = (
    ROOT / "src/services/annotations/symbols.ts"
)

source = SYMBOLS_PATH.read_text(
    encoding="utf-8"
)

GLYPHS = {
    glyph_id: ord(character)
    for glyph_id, character in re.findall(
        r'"id"\s*:\s*"([^"]+)"\s*,\s*'
        r'"label"\s*:\s*"[^"]*"\s*,\s*'
        r'"character"\s*:\s*"([^"]+)"',
        source,
    )
}

if not GLYPHS:
    raise ValueError("No catalogue glyphs found.")

print(f"Found {len(GLYPHS)} catalogue glyphs")

font = TTFont(FONT_PATH)

glyph_set = font.getGlyphSet()
cmap = font.getBestCmap()

result = {}

for glyph_id, codepoint in GLYPHS.items():
    glyph_name = cmap.get(codepoint)

    if glyph_name is None:
        raise ValueError(
            f"Missing glyph: {glyph_id}"
        )

    glyph = glyph_set[glyph_name]

    svg_pen = SVGPathPen(glyph_set)
    glyph.draw(svg_pen)

    bounds_pen = BoundsPen(glyph_set)
    glyph.draw(bounds_pen)

    if bounds_pen.bounds is None:
        raise ValueError(
            f"Missing bounds: {glyph_id}"
        )

    x_min, y_min, x_max, y_max = (
        bounds_pen.bounds
    )

    result[glyph_id] = {
        "path": svg_pen.getCommands(),
        "xMin": x_min,
        "yMin": y_min,
        "width": x_max - x_min,
        "height": y_max - y_min,
    }

    print(
        f"{glyph_id}: "
        f"{x_max - x_min:.2f} x "
        f"{y_max - y_min:.2f}"
    )

OUTPUT_PATH.parent.mkdir(
    parents=True,
    exist_ok=True,
)

output = """// Generated from Bravura.otf.
// Bravura is licensed under the SIL Open Font License 1.1.
// Do not edit manually.

export interface MusicalGlyphPath {
  path: string;
  xMin: number;
  yMin: number;
  width: number;
  height: number;
}

export const musicalGlyphPaths:
  Record<string, MusicalGlyphPath> =
"""

output += json.dumps(result, indent=2)
output += ";\n"

OUTPUT_PATH.write_text(
    output,
    encoding="utf-8",
)

font.close()

print(f"Generated: {OUTPUT_PATH}")
