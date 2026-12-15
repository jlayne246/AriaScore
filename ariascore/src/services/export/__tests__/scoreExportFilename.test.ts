import { scoreExportFilename } from "../scoreExportFilename";

describe("scoreExportFilename", () => {
  it("preserves the score title and adds a single PDF extension", () => {
    expect(scoreExportFilename("Ave Maria")).toBe("Ave Maria.pdf");
    expect(scoreExportFilename("Ave Maria.PDF")).toBe("Ave Maria.pdf");
  });
  it("sanitizes unsafe characters and empty names", () => {
    expect(scoreExportFilename("A/B:C")).toBe("A_B_C.pdf");
    expect(scoreExportFilename("...")).toBe("Score.pdf");
    expect(scoreExportFilename("CON")).toBe("_CON.pdf");
  });
  it("limits long titles without splitting surrogate pairs", () => {
    expect(Array.from(scoreExportFilename("🎵".repeat(100))).length).toBe(64);
  });
});
