import { defaultAnnotationPreferences, normalizeAnnotationPreferences, rememberToolPreferences } from "../annotationPreferences";

jest.mock("../../../../utils/database", () => ({ openDatabase: jest.fn() }));

describe("palm rejection defaults", () => {
  test("fresh installs allow finger input by default", () => {
    expect(defaultAnnotationPreferences.palmRejectionEnabled).toBe(false);
    expect(normalizeAnnotationPreferences(undefined).palmRejectionEnabled).toBe(false);
    expect(normalizeAnnotationPreferences({ version: 1 }).palmRejectionEnabled).toBe(false);
  });

  test.each([true, false])("preserves explicitly saved palm rejection: %s", enabled => {
    expect(normalizeAnnotationPreferences({ version: 1, palmRejectionEnabled: enabled }).palmRejectionEnabled).toBe(enabled);
  });
});

test("configuring symbol defaults without selecting one preserves the active tool", () => {
  const previous = defaultAnnotationPreferences;
  const next = rememberToolPreferences(previous, { ...previous.tools.symbol, tool: "symbol", inputMode: "auto", palmRejectionEnabled: false, width: 40, color: "#123456" });
  expect(next.activeTool).toBe("pen");
  expect(next.tools.pen).toEqual(previous.tools.pen);
  expect(next.tools.symbol.width).toBe(40);
  expect(next.customColors).toContain("#123456");
  expect(next.palmRejectionEnabled).toBe(previous.palmRejectionEnabled);
});

test("span length persists independently of symbol size", () => {
  const restored = normalizeAnnotationPreferences({ version: 1, tools: { symbol: { glyph: "spanStaff5", width: 42, spanLength: 0.36 } } });
  expect(restored.tools.symbol.glyph).toBe("spanStaff5");
  expect(restored.tools.symbol.width).toBe(42);
  expect(restored.tools.symbol.spanLength).toBeCloseTo(0.36);
  expect(normalizeAnnotationPreferences({ version: 1, tools: { symbol: { glyph: "accidentalFlat", spanLength: 0.36 } } }).tools.symbol.spanLength).toBeUndefined();
});
