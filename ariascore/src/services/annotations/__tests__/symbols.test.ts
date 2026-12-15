import { symbolGroups, symbolsById } from "../symbols";
import { musicalGlyphPaths } from "../musicalGlyphPaths";

describe("musical symbol catalogue", () => {
  it("has unique IDs and a renderable outline for every symbol", () => {
    const symbols = symbolGroups.flatMap(group => group.symbols);
    expect(symbolsById.size).toBe(symbols.length);
    expect(Object.keys(musicalGlyphPaths).sort()).toEqual(symbols.map(symbol => symbol.id).sort());
    for (const symbol of symbols) {
      const glyph = musicalGlyphPaths[symbol.id];
      expect(glyph.path).toBeTruthy();
      expect(glyph.width).toBeGreaterThan(0);
      expect(glyph.height).toBeGreaterThan(0);
    }
  });
});
