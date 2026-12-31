export const MAX_EMAIL_PDF_BYTES=10*1024*1024;
export type EmailImportItem={id:string;name:string;bytes:number;receivedAt:string};
export type EmailInbox={address:string;subjectCode?:string;files:EmailImportItem[]};
const digest=/^[a-f0-9]{64}$/;
export function validateInbox(input:unknown):EmailInbox {
  const value=input as EmailInbox;
  if(!value||typeof value.address!=="string"||!/^\S+@\S+$/.test(value.address)||!Array.isArray(value.files)||value.files.length>100)throw new Error("Invalid import mailbox response.");
  if(value.subjectCode!==undefined&&!/^[a-f0-9]{32}$/.test(value.subjectCode))throw new Error("Invalid email subject code.");
  for(const i of value.files){
    if(!i||!digest.test(i.id)||typeof i.name!=="string"||!i.name.toLowerCase().endsWith(".pdf")||i.name.length>125||/[/\\\x00-\x1f]/.test(i.name)||!Number.isSafeInteger(i.bytes)||i.bytes<5||i.bytes>MAX_EMAIL_PDF_BYTES||!Number.isFinite(Date.parse(i.receivedAt)))throw new Error("Invalid pending import.");
  }
  return value;
}
export function createEmailImportClient(origin:string,token:string,request:typeof fetch=fetch){
  const url=new URL(origin);
  if(url.protocol!=="https:"||url.username||url.password||url.pathname!=="/"||url.search||url.hash||!digest.test(token))throw new Error("Invalid lab endpoint or access key.");
  async function call(path:string,method="GET"){
    const response=await request(url.origin+path,{method,redirect:"error",headers:{Authorization:"Bearer "+token,Accept:method==="GET"?"application/json, application/pdf":"*/*"}});
    if(!response.ok)throw new Error(response.status===401?"Invalid mailbox access key.":"Email import service unavailable ("+response.status+").");
    return response;
  }
  function path(id:string){if(!digest.test(id))throw new Error("Invalid import ID.");return "/v1/inbox/"+id;}
  return {
    async list(){return validateInbox(await (await call("/v1/inbox")).json());},
    async download(item:EmailImportItem){
      const response=await call(path(item.id));
      if(response.headers.get("Content-Type")!=="application/pdf"||Number(response.headers.get("Content-Length"))!==item.bytes)throw new Error("Unexpected PDF response.");
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(bytes.length!==item.bytes||bytes.length>MAX_EMAIL_PDF_BYTES)throw new Error("PDF length mismatch.");
      return bytes;
    },
    async acknowledge(id:string){await call(path(id),"DELETE");}
  };
}
export type EmailImportClient=ReturnType<typeof createEmailImportClient>;
// An interrupted acknowledgment is retried without re-inserting a durable local score.
export async function deliverEmailImport(client:EmailImportClient,item:EmailImportItem,commit:(bytes:Uint8Array,item:EmailImportItem)=>Promise<void>){
  const bytes=await client.download(item);
  await commit(bytes,item);
  await client.acknowledge(item.id);
}
