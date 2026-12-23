import { PDFDocument } from "pdf-lib";

export function parsePageSelection(input: string, total: number): number[] {
  if (!input.trim()) return [];
  const pages = new Set<number>();
  for (const part of input.split(",")) {
    const match = /^\s*(\d+)(?:\s*[-–—]\s*(\d+))?\s*$/.exec(part);
    if (!match) throw new Error("Enter page numbers or ranges, e.g. 2, 5–8, 12.");
    const start=Number(match[1]),end=Number(match[2]??match[1]);
    if (!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start||end>total)
      throw new Error("Use page numbers from 1 to "+total+" in ascending ranges.");
    for (let i=start;i<=end;i++) pages.add(i);
  }
  return [...pages].sort((a,b)=>a-b);
}

export function formatPageSelection(pages: number[]): string {
  const sorted=[...new Set(pages)].sort((a,b)=>a-b);
  const ranges:string[]=[];
  for(let i=0;i<sorted.length;i++){
    const start=sorted[i];let end=start;
    while(i+1<sorted.length&&sorted[i+1]===end+1)end=sorted[++i];
    ranges.push(start===end?String(start):start+"–"+end);
  }
  return ranges.join(", ");
}

export async function extractPdfPages(source:Uint8Array, pageNumbers:number[]):Promise<Uint8Array>{
  const original=await PDFDocument.load(source);
  if(!pageNumbers.length||pageNumbers.some(p=>!Number.isInteger(p)||p<1||p>original.getPageCount()))
    throw new Error("Select at least one valid page.");
  const sorted=[...new Set(pageNumbers)].sort((a,b)=>a-b);
  const output=await PDFDocument.create();
  const pages=await output.copyPages(original,sorted.map(p=>p-1));
  pages.forEach(p=>output.addPage(p));
  return output.save();
}
