import {importEmailPdf} from "../localImport";
import type {EmailImportClient,EmailImportItem} from "../client";

jest.mock("expo-file-system",()=>({File:jest.fn()}));
jest.mock("expo-file-system/legacy",()=>({
  cacheDirectory:"file:///cache/",documentDirectory:"file:///documents/",
  makeDirectoryAsync:jest.fn(),getInfoAsync:jest.fn(async()=>({exists:false})),
  moveAsync:jest.fn(),deleteAsync:jest.fn(),
}));
jest.mock("expo-crypto",()=>({randomUUID:()=>"scratch"}));
jest.mock("../../../../utils/database",()=>({
  getDatabase:jest.fn(async()=>({withExclusiveTransactionAsync:async(fn:any)=>fn({
    getFirstAsync:jest.fn(async()=>null),runAsync:jest.fn(),
  })})),
}));
jest.mock("../../../../utils/library/cache",()=>({clearCachedCatalogue:jest.fn()}));
jest.mock("../../../../native/AriaScorePdfRenderer",()=>({
  __esModule:true,default:{getPageCount:jest.fn(async()=>1)},
}));
jest.mock("../../cloud/drive/expoMedia",()=>({fingerprintFile:jest.fn()}));
jest.mock("../../cloud/drive/liveLibrary",()=>({requestAutomaticSync:jest.fn()}));

const item:EmailImportItem={id:"a".repeat(64),name:"Test.pdf",bytes:5,receivedAt:"2026-12-31T00:00:00Z"};
const {File}=jest.requireMock("expo-file-system");
const {fingerprintFile}=jest.requireMock("../../cloud/drive/expoMedia");
const client=()=>({download:jest.fn(async()=>new Uint8Array(5)),acknowledge:jest.fn(async()=>{}),list:jest.fn(),mailbox:jest.fn(async()=>({address:"import@example.com",verified:true})),revoke:jest.fn(async()=>{})} as EmailImportClient);

beforeEach(()=>{
  jest.clearAllMocks();
  fingerprintFile.mockResolvedValue({sha256:item.id,bytes:item.bytes});
});

test("waits for native PDF write before hashing or acknowledging",async()=>{
  let finishWrite!:()=>void;
  let startWrite!:()=>void;
  const started=new Promise<void>(resolve=>{startWrite=resolve;});
  const writing=new Promise<void>(resolve=>{finishWrite=resolve;});
  File.mockImplementation(()=>({create:jest.fn(),write:jest.fn(()=>{startWrite();return writing;})}));
  const api=client();
  const importing=importEmailPdf(api,item);
  await started;
  expect(fingerprintFile).not.toHaveBeenCalled();
  expect(api.acknowledge).not.toHaveBeenCalled();
  finishWrite();
  await importing;
  expect(fingerprintFile).toHaveBeenCalledTimes(1);
  expect(api.acknowledge).toHaveBeenCalledWith(item.id);
});

test("keeps the server item pending if native write fails",async()=>{
  File.mockImplementation(()=>({create:jest.fn(),write:jest.fn(async()=>{throw Error("write failed");})}));
  const api=client();
  await expect(importEmailPdf(api,item)).rejects.toThrow("write failed");
  expect(fingerprintFile).not.toHaveBeenCalled();
  expect(api.acknowledge).not.toHaveBeenCalled();
});
