import { PDFDocument } from "pdf-lib";
import type { Annotation } from "../annotations/types";
import { flattenPageAnnotations } from "./annotatedPdf";

export type SetlistPdfInput = { source: string; title: string; startPage?: number; endPage?: number; annotations?: Annotation[] };

// Sequential inputs avoid retaining all source PDFs simultaneously.
export async function createSetlistPdf(inputs: AsyncIterable<SetlistPdfInput> | Iterable<SetlistPdfInput>): Promise<string> {
  const result = await PDFDocument.create();
  for await (const input of inputs) {
    try {
      const source = await PDFDocument.load(input.source);
      const start = input.startPage ?? 1;
      const end = input.endPage ?? source.getPageCount();
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > source.getPageCount()) throw new Error("Invalid page range.");
      const pages = await result.copyPages(source, Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i));
      pages.forEach(page => result.addPage(page));
      if (input.annotations?.length) await flattenPageAnnotations(result, pages, input.annotations, start - 1);
    } catch (error) {
      throw new Error(input.title + ": " + (error instanceof Error ? error.message : "Unable to copy PDF pages."));
    }
  }
  if (!result.getPageCount()) throw new Error("The setlist has no pages.");
  return result.saveAsBase64();
}
