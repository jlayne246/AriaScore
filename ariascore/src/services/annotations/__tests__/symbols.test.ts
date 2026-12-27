import { symbolGroups, symbolsById } from "../symbols";
import { isSpanGlyph, spanPreviewGeometry } from "../musicalSpans";
import { musicalGlyphPaths } from "../musicalGlyphPaths";

describe("musical symbol catalogue", () => {
  it("has unique IDs and a renderable outline for every symbol", () => {
    const symbols = symbolGroups.flatMap(group => group.symbols);
    expect(symbolsById.size).toBe(symbols.length);
    expect(Object.keys(musicalGlyphPaths).sort()).toEqual(symbols.filter(symbol => !isSpanGlyph(symbol.id)).map(symbol => symbol.id).sort());
    for (const symbol of symbols) {
      if (isSpanGlyph(symbol.id)) {
        const geometry = spanPreviewGeometry(symbol.id);
        expect(geometry.strokes.length).toBeGreaterThan(0);
        for (const mark of geometry.marks) expect(musicalGlyphPaths[mark.glyph]).toBeDefined();
        continue;
      }
      const glyph = musicalGlyphPaths[symbol.id];
      expect(glyph.path).toBeTruthy();
      expect(glyph.width).toBeGreaterThan(0);
      expect(glyph.height).toBeGreaterThan(0);
    }
  });
});
