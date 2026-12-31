import {createEmailImportClient,deliverEmailImport,validateInbox,validateEnrollment,enrollEmailMailbox,type EmailImportClient} from "../client";
const id="a".repeat(64);
const item={id,name:"Test.pdf",bytes:5,receivedAt:"2026-12-31T00:00:00Z"};
test("rejects unsafe endpoints and malformed mailbox results",()=>{
 expect(()=>createEmailImportClient("http://localhost","b".repeat(64))).toThrow();
 expect(()=>validateInbox({address:"a@b",files:[{...item,name:"../Test.pdf"}]})).toThrow();
 expect(()=>validateInbox({address:"a@b",files:[{...item,bytes:100000000}]})).toThrow();
});
test("acknowledges only after a durable import",async()=>{
 const events:string[]=[];
 const client={download:jest.fn(async()=>{events.push("download");return new Uint8Array(5);}),acknowledge:jest.fn(async()=>{events.push("ack");}),list:jest.fn(),mailbox:jest.fn(async()=>({address:"import@example.com",verified:true})),revoke:jest.fn(async()=>{})} as EmailImportClient;
 await expect(deliverEmailImport(client,item,async()=>{throw Error("save failed");})).rejects.toThrow("save failed");
 expect(client.acknowledge).not.toHaveBeenCalled();
 events.length=0;
 await deliverEmailImport(client,item,async()=>{events.push("save");});
 expect(events).toEqual(["download","save","ack"]);
});

test("validates assigned addresses and sends an invitation only in the enrollment request",async()=>{
 const enrollment={token:"c".repeat(64),address:"import+"+"a".repeat(32)+"@example.com",verificationAddress:"import+verify-"+"b".repeat(32)+"@example.com",expiresAt:"2027-01-01T00:00:00Z"};
 expect(validateEnrollment(enrollment)).toEqual(enrollment);
 expect(()=>validateEnrollment({...enrollment,verificationAddress:"evil@example.com?bcc=x@y.com"})).toThrow();
 const request=jest.fn(async()=>({ok:true,json:async()=>enrollment} as Response));
 await expect(enrollEmailMailbox("https://example.com","test@example.com","test-invite",request as typeof fetch)).resolves.toEqual(enrollment);
 expect(request).toHaveBeenCalledWith("https://example.com/v1/enrollment",expect.objectContaining({method:"POST",body:JSON.stringify({sender:"test@example.com",invite:"test-invite"})}));
});
