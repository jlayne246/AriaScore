const mockFiles=new Map<string,string>();
let mockSequence=0;
jest.mock("expo-crypto",()=>({randomUUID:()=>String(++mockSequence)}));
jest.mock("expo-file-system/legacy",()=>({
  cacheDirectory:"file:///cache/",
  copyAsync:async({from,to}:{from:string;to:string})=>{
    const content=mockFiles.get(from);
    if(content===undefined)throw new Error("Missing file");
    mockFiles.set(to,content);
  },
  deleteAsync:async(uri:string)=>{mockFiles.delete(uri);},
}));
import {preserveScanCapture} from "../scanCaptureStorage";

test("each capture retains distinct pixels even when the native camera reuses a URI",async()=>{
  const camera="file:///camera.jpg";
  mockFiles.set(camera,"first image");
  const first=await preserveScanCapture(camera);
  mockFiles.set(camera,"second image");
  const second=await preserveScanCapture(camera);
  expect(first).not.toBe(second);
  expect(mockFiles.get(first)).toBe("first image");
  expect(mockFiles.get(second)).toBe("second image");
});
test("a failed copy does not create a usable page",async()=>{
  await expect(preserveScanCapture("file:///missing.jpg")).rejects.toThrow("Missing file");
});
