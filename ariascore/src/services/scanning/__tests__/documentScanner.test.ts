const mockScan = jest.fn();
const mockCancel = jest.fn();
jest.mock("react-native",()=>({Platform:{OS:"android"}}));
jest.mock("expo",()=>({requireOptionalNativeModule:()=>({scan:(...args:unknown[])=>mockScan(...args),cancelOpening:()=>mockCancel()})}));
import { isDocumentScannerAvailable, scanDocuments, cancelDocumentScannerOpening } from "../../../../native/AriaScoreDocumentScanner";

beforeEach(()=>{mockScan.mockReset();mockCancel.mockReset();});
test("passes the remaining score limits to native scanner and preserves page order",async()=>{
  mockScan.mockResolvedValue(["file:///a.jpg","file:///b.jpg"]);
  expect(isDocumentScannerAvailable).toBe(true);
  expect(await scanDocuments(98,95*1024*1024)).toEqual(["file:///a.jpg","file:///b.jpg"]);
  expect(mockScan).toHaveBeenCalledWith(98,95*1024*1024);
});
test("native cancellation returns no pages and does not become an error",async()=>{
  mockScan.mockResolvedValue(null);
  mockCancel.mockResolvedValue(true);
  expect(await scanDocuments(100,100*1024*1024)).toBeNull();
  expect(await cancelDocumentScannerOpening()).toBe(true);
});
test("scanner failure propagates to the review UI fallback",async()=>{
  mockScan.mockRejectedValue(new Error("Scanner unavailable"));
  await expect(scanDocuments(10,500000)).rejects.toThrow("Scanner unavailable");
});
