import { PDFDocument, decodeFromBase64 } from "pdf-lib";
import { createScannedScore, validateScanBatch, MAX_SCAN_BYTES, MAX_SCAN_PAGES, type ScanPage } from "../scanPdf";

const mockFiles = new Map<string, Uint8Array>();
let mockOutput: Uint8Array | undefined;
const mockImport = jest.fn(async (uri: string, name: string) => ({
  uri: "file:///scores/result.pdf", originalFilename: name,
}));
const mockFilter = jest.fn(async (bytes:Uint8Array, ..._args:unknown[])=>bytes);
jest.mock("../scanFilterRenderer",()=>({renderScanFilter:(...args: Parameters<typeof mockFilter>)=>mockFilter(...args)}));
const mockCrop = jest.fn(async (bytes:Uint8Array,..._args:unknown[])=>bytes);
jest.mock("../scanCropRenderer",()=>({renderScanCrop:(...args:Parameters<typeof mockCrop>)=>mockCrop(...args)}));
const mockDelete = jest.fn(async () => {});
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class {
    uri: string;
    constructor(...parts: string[]) { this.uri = parts.join("/"); }
    bytes() { return Promise.resolve(mockFiles.get(this.uri)!); }
    create() {}
    write(bytes: Uint8Array) { mockOutput = bytes; }
  },
}));
jest.mock("expo-file-system/legacy", () => ({
  deleteAsync: (...args: unknown[]) => (mockDelete as Function)(...args),
}));
jest.mock("../../../../utils/fileUtils", () => ({
  importPdfFromUri: (...args: unknown[]) => (mockImport as Function)(...args),
}));

const png = decodeFromBase64("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Z1sAAAAASUVORK5CYII=");
const page = (uri: string, rotation=0): ScanPage => ({uri,rotation,size:png.length});
beforeEach(() => {
  mockFiles.clear(); mockOutput=undefined; mockImport.mockClear(); mockDelete.mockClear(); mockFilter.mockClear(); mockCrop.mockClear();
});
test("embeds one image per page in review order and preserves manual rotations",async()=>{
  mockFiles.set("a",png);mockFiles.set("b",png);
  const result=await createScannedScore([page("a",90),page("b")],"My score",()=>{});
  expect(result.originalFilename).toBe("My score.pdf");
  expect(mockImport).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledTimes(1);
  const pdf=await PDFDocument.load(mockOutput!);
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPages().map(p=>p.getRotation().angle)).toEqual([90,0]);
});
test("rejects invalid input before publishing a score",async()=>{
  mockFiles.set("bad",Uint8Array.from([1,2,3]));
  await expect(createScannedScore([page("bad")],"Bad",()=>{})).rejects.toThrow("not a JPEG or PNG");
  await expect(createScannedScore(Array(MAX_SCAN_PAGES+1).fill(page("bad")),"Bad",()=>{})).rejects.toThrow("up to 100 pages");
  expect(mockImport).not.toHaveBeenCalled();
});

test("accepts a large batch and rejects only the new safety thresholds",async()=>{
  expect(()=>validateScanBatch(Array(60).fill(page("a")))).not.toThrow();
  expect(()=>validateScanBatch([{...page("a"),size:MAX_SCAN_BYTES+1}])).toThrow("100 MB");
  mockFiles.set("a",png);
  await createScannedScore(Array(25).fill(page("a")),"Long score",()=>{});
  const pdf=await PDFDocument.load(mockOutput!);
  expect(pdf.getPageCount()).toBe(25);
});

test("only filtered pages are processed before PDF embedding",async()=>{mockFiles.set("a",png);mockFiles.set("b",png);await createScannedScore([page("a"),{...page("b",90),filter:"enhanced",intensity:0.5}],"Filtered",()=>{});expect(mockFilter).toHaveBeenCalledTimes(1);expect(mockFilter).toHaveBeenCalledWith(png,false,"enhanced",0.5);const pdf=await PDFDocument.load(mockOutput!);expect(pdf.getPages().map(p=>p.getRotation().angle)).toEqual([0,90]);});

test("zero-strength monochrome remains grayscale in the exported PDF",async()=>{
  mockFiles.set("a",png);mockFiles.set("b",png);
  await createScannedScore([{...page("a"),filter:"blackWhite",intensity:0},{...page("b"),filter:"enhanced",intensity:0}],"Monochrome",()=>{});
  expect(mockFilter).toHaveBeenCalledTimes(1);
  expect(mockFilter).toHaveBeenCalledWith(png,false,"blackWhite",0);
});

test("cropped pages use the shared crop and filter renderer before embedding",async()=>{
  const crop:[{x:number;y:number},{x:number;y:number},{x:number;y:number},{x:number;y:number}]=[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}];
  mockFiles.set("a",png);
  await createScannedScore([{...page("a",90),crop,filter:"blackWhite",intensity:.5}],"Crop",()=>{});
  expect(mockCrop).toHaveBeenCalledWith(png,false,crop,"blackWhite",.5);
  expect(mockFilter).not.toHaveBeenCalled();
  const pdf=await PDFDocument.load(mockOutput!);
  expect(pdf.getPages()[0].getRotation().angle).toBe(90);
});
