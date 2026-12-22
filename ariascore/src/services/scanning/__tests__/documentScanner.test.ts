const mockScan = jest.fn();
const mockScanWithMode = jest.fn();
const mockCancel = jest.fn();
jest.mock("react-native",()=>({Platform:{OS:"android"}}));
jest.mock("expo",()=>({requireOptionalNativeModule:()=>({scan:(...args:unknown[])=>mockScan(...args),scanWithMode:(...args:unknown[])=>mockScanWithMode(...args),cancelOpening:()=>mockCancel()})}));
import { isDocumentScannerAvailable, scanDocuments, cancelDocumentScannerOpening } from "../../../../native/AriaScoreDocumentScanner";

beforeEach(()=>{mockScan.mockReset();mockScanWithMode.mockReset();mockCancel.mockReset();});
test("passes the remaining score limits to native scanner and preserves page order",async()=>{
  mockScanWithMode.mockResolvedValue(["file:///a.jpg","file:///b.jpg"]);
  expect(isDocumentScannerAvailable).toBe(true);
  expect(await scanDocuments(98,95*1024*1024)).toEqual(["file:///a.jpg","file:///b.jpg"]);
  expect(mockScanWithMode).toHaveBeenCalledWith(98,95*1024*1024,"base");
  expect(mockScan).not.toHaveBeenCalled();
});
test("native cancellation returns no pages and does not become an error",async()=>{
  mockScanWithMode.mockResolvedValue(null);
  mockCancel.mockResolvedValue(true);
  expect(await scanDocuments(100,100*1024*1024)).toBeNull();
  expect(await cancelDocumentScannerOpening()).toBe(true);
});
test("scanner failure propagates to the review UI fallback",async()=>{
  mockScanWithMode.mockRejectedValue(new Error("Scanner unavailable"));
  await expect(scanDocuments(10,500000)).rejects.toThrow("Scanner unavailable");
});

test("alternative scanner modes can be selected from JavaScript",async()=>{mockScanWithMode.mockResolvedValue(["file:///a.jpg"]);await scanDocuments(5,500000,"filters");expect(mockScanWithMode).toHaveBeenCalledWith(5,500000,"filters");});
