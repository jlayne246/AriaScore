import { PDFDocument } from "pdf-lib";

export type PageRange = { start: number; end: number };

export async function createExcerpt(source: string, range: PageRange): Promise<string> {
  const pdf = await PDFDocument.load(source);
  if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 1 || range.end < range.start || range.end > pdf.getPageCount()) {
    throw new Error("Invalid PDF page range.");
  }
  const result = await PDFDocument.create();
  const indices = Array.from({ length: range.end - range.start + 1 }, (_, i) => range.start - 1 + i);
  const pages = await result.copyPages(pdf, indices);
  pages.forEach(page => result.addPage(page));
  return result.saveAsBase64();
}

