const mockIOSScan = jest.fn();
const mockIOSCancel = jest.fn();
jest.mock("react-native",()=>({Platform:{OS:"ios"}}));
jest.mock("expo",()=>({requireOptionalNativeModule:()=>({
  scan:(...args:unknown[])=>mockIOSScan(...args),
  cancelOpening:()=>mockIOSCancel(),
})}));
import { isDocumentScannerAvailable, scanDocuments, cancelDocumentScannerOpening } from "../../../../native/AriaScoreDocumentScanner";

beforeEach(()=>{mockIOSScan.mockReset();mockIOSCancel.mockReset();});
test("iOS routes to VisionKit using the same ordered file result and limits",async()=>{
  mockIOSScan.mockResolvedValue(["file:///visionkit-1.jpg","file:///visionkit-2.jpg"]);
  expect(isDocumentScannerAvailable).toBe(true);
  expect(await scanDocuments(12,40*1024*1024)).toEqual(["file:///visionkit-1.jpg","file:///visionkit-2.jpg"]);
  expect(mockIOSScan).toHaveBeenCalledWith(12,40*1024*1024);
});
test("iOS cancellation resolves without an error",async()=>{
  mockIOSScan.mockResolvedValue(null);
  mockIOSCancel.mockResolvedValue(true);
  expect(await scanDocuments(100,100*1024*1024)).toBeNull();
  expect(await cancelDocumentScannerOpening()).toBe(true);
});
test("camera permission rejection reaches the shared fallback",async()=>{
  mockIOSScan.mockRejectedValue(new Error("Allow camera access in Settings to scan music."));
  await expect(scanDocuments(5,100000)).rejects.toThrow("Allow camera access");
});
