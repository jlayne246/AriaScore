import { isQuickDrawingTool, requiresToolConfirmation, usesLiveToolSettings, symbolPickerHighlight } from "../toolSelection";
import type { AnnotationTool } from "../types";

describe("annotation tool activation", () => {
  const drawing: AnnotationTool[] = ["pen", "highlighter", "eraser"];
  const explicit: AnnotationTool[] = ["text", "link"];
  test.each(drawing)("%s uses its remembered settings with no confirmation", tool => {
    expect(isQuickDrawingTool(tool)).toBe(true);
    expect(usesLiveToolSettings(tool, false)).toBe(true);
    expect(requiresToolConfirmation(tool, false)).toBe(false);
  });
  test("symbol selection is live, but the tool first opens the palette", () => {
    expect(isQuickDrawingTool("symbol")).toBe(false);
    expect(usesLiveToolSettings("symbol", false)).toBe(true);
    expect(requiresToolConfirmation("symbol", false)).toBe(false);
  });
  test.each(explicit)("%s retains explicit confirmation", tool => {
    expect(isQuickDrawingTool(tool)).toBe(false);
    expect(usesLiveToolSettings(tool, false)).toBe(false);
    expect(requiresToolConfirmation(tool, false)).toBe(true);
  });
  test.each([...drawing, "symbol", ...explicit] as AnnotationTool[])("editing an existing %s retains confirmation", tool => {
    expect(usesLiveToolSettings(tool, true)).toBe(false);
    expect(requiresToolConfirmation(tool, true)).toBe(true);
  });
});

test("fresh picker ignores remembered glyph; existing object editing highlights it", () => {
  expect(symbolPickerHighlight("dynamic-p", false)).toBeUndefined();
  expect(symbolPickerHighlight("dynamic-p", true)).toBe("dynamic-p");
  expect(symbolPickerHighlight(undefined, true)).toBeUndefined();
});
