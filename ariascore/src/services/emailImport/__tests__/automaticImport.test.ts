jest.mock("@react-native-async-storage/async-storage",()=>({getItem:jest.fn(async()=>null),setItem:jest.fn(async()=>{})}));
jest.mock("../../../../config/build",()=>({ENABLE_INTERNAL_FEATURES:true}));
jest.mock("../localImport",()=>({importEmailPdf:jest.fn()}));
jest.mock("../mailboxStorage",()=>({loadMailbox:jest.fn()}));
import {automaticEmailImportsEnabled,setAutomaticEmailImports,processPending,tryEmailOperation,subscribeAutomaticEmailImportRequest,requestAutomaticEmailImport} from "../automaticImport";
import type {EmailImportClient,EmailImportItem} from "../client";
const item:EmailImportItem={id:"a".repeat(64),name:"Test.pdf",bytes:5,receivedAt:"2027-01-01T00:00:00Z"};
const items=[item,{...item,id:"b".repeat(64)},{...item,id:"c".repeat(64)}];
const client=()=>({list:jest.fn(async()=>({address:"import@example.com",files:items})),download:jest.fn(),acknowledge:jest.fn(),mailbox:jest.fn(),revoke:jest.fn()} as EmailImportClient);
test("manual mode is default and opt-in is persisted",async()=>{
 expect(await automaticEmailImportsEnabled()).toBe(false);
 await setAutomaticEmailImports(true);
 expect(jest.requireMock("@react-native-async-storage/async-storage").setItem).toHaveBeenCalledWith("ariascore.email-import.automatic.v1","true");
});
test("serial imports, failures retained by importer, duplicate not counted as new",async()=>{
 const order:string[]=[];
 const run=jest.fn(async(_api:EmailImportClient,file:EmailImportItem)=>{order.push(file.id);if(file===items[1])throw Error("download failed");return file===item;});
 expect(await processPending(client(),()=>true,run)).toEqual({imported:1,processed:2,failed:1});
 expect(order).toEqual(items.map(i=>i.id));
});
test("leaving an eligible screen stops before the next PDF",async()=>{
 let safe=true;
 const run=jest.fn(async()=>{safe=false;return true;});
 expect(await processPending(client(),()=>safe,run)).toEqual({imported:1,processed:1,failed:0});
 expect(run).toHaveBeenCalledTimes(1);
});
test("manual and automatic operations share a lock",()=>{
 const release=tryEmailOperation();expect(release).toBeDefined();
 expect(tryEmailOperation()).toBeUndefined();release!();
 const next=tryEmailOperation();expect(next).toBeDefined();next!();release!();
});

test("enabling auto import requests an immediate check after persistence",async()=>{
 const listener=jest.fn();const off=subscribeAutomaticEmailImportRequest(listener);
 await setAutomaticEmailImports(false);expect(listener).not.toHaveBeenCalled();
 await setAutomaticEmailImports(true);expect(listener).toHaveBeenCalledTimes(1);
 requestAutomaticEmailImport();expect(listener).toHaveBeenCalledTimes(2);
 off();requestAutomaticEmailImport();expect(listener).toHaveBeenCalledTimes(2);
});
