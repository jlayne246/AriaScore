import { PDFDocument, degrees } from "pdf-lib";
import { createExcerpt } from "../pdfExcerpt";

describe("PDF excerpts", () => {
  it("copies only the selected pages, preserving dimensions and rotation", async () => {
    const source = await PDFDocument.create();
    source.addPage([100, 200]);
    source.addPage([300, 400]).setRotation(degrees(90));
    source.addPage([500, 600]);
    const result = await PDFDocument.load(await createExcerpt(await source.saveAsBase64(), { start: 2, end: 3 }));
    expect(result.getPageCount()).toBe(2);
    expect(result.getPage(0).getSize()).toEqual({ width: 300, height: 400 });
    expect(result.getPage(0).getRotation().angle).toBe(90);
    expect(result.getPage(1).getSize()).toEqual({ width: 500, height: 600 });
  });
  it("rejects invalid ranges", async () => {
    const source = await PDFDocument.create();
    source.addPage();
    const data = await source.saveAsBase64();
    for (const range of [{ start: 0, end: 1 }, { start: 1, end: 2 }, { start: 2, end: 1 }, { start: 1.5, end: 1.5 }]) {
      await expect(createExcerpt(data, range)).rejects.toThrow("Invalid PDF page range");
    }
  });
});
