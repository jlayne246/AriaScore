import { PDFDocument, degrees } from "pdf-lib";
import { extractPdfPages,formatPageSelection,parsePageSelection } from "../pdfPages";
test("range selection is deduplicated and kept in source order",()=>{
  expect(parsePageSelection("9, 3–5, 4, 1-2",10)).toEqual([1,2,3,4,5,9]);
  expect(formatPageSelection([9,3,4,2,1,5])).toBe("1–5, 9");
  expect(parsePageSelection("",10)).toEqual([]);
});
test.each(["0","11","5-2","1.5","2,","a","-3"])("rejects invalid page expression %s",v=>{
  expect(()=>parsePageSelection(v,10)).toThrow();
});
test("extracts non-consecutive pages with dimensions and rotations preserved",async()=>{
  const doc=await PDFDocument.create();
  doc.addPage([100,200]);doc.addPage([300,400]);doc.addPage([500,600]).setRotation(degrees(90));
  const bytes=await doc.save();
  const result=await PDFDocument.load(await extractPdfPages(bytes,[3,1,3]));
  expect(result.getPages().map(p=>[p.getWidth(),p.getHeight(),p.getRotation().angle])).toEqual([[100,200,0],[500,600,90]]);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
  await expect(extractPdfPages(bytes,[])).rejects.toThrow();
  await expect(extractPdfPages(bytes,[4])).rejects.toThrow();
});
