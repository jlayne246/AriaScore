import {createEmailImportClient,deliverEmailImport,validateInbox,type EmailImportClient} from "../client";
const id="a".repeat(64);
const item={id,name:"Test.pdf",bytes:5,receivedAt:"2026-12-31T00:00:00Z"};
test("rejects unsafe endpoints and malformed mailbox results",()=>{
 expect(()=>createEmailImportClient("http://localhost","b".repeat(64))).toThrow();
 expect(()=>validateInbox({address:"a@b",files:[{...item,name:"../Test.pdf"}]})).toThrow();
 expect(()=>validateInbox({address:"a@b",files:[{...item,bytes:100000000}]})).toThrow();
});
test("acknowledges only after a durable import",async()=>{
 const events:string[]=[];
 const client={download:jest.fn(async()=>{events.push("download");return new Uint8Array(5);}),acknowledge:jest.fn(async()=>{events.push("ack");}),list:jest.fn()} as EmailImportClient;
 await expect(deliverEmailImport(client,item,async()=>{throw Error("save failed");})).rejects.toThrow("save failed");
 expect(client.acknowledge).not.toHaveBeenCalled();
 events.length=0;
 await deliverEmailImport(client,item,async()=>{events.push("save");});
 expect(events).toEqual(["download","save","ack"]);
});
