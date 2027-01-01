export const MAX_EMAIL_PDF_BYTES=10*1024*1024;
export type EmailImportItem={id:string;name:string;bytes:number;receivedAt:string};
export type EmailEnrollment={token:string;address:string;verificationAddress:string;expiresAt:string};
export type EmailMailbox={address:string;verified:boolean};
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
const alias=/^import\+[a-f0-9]{32}@[a-z0-9.-]+\.[a-z]{2,63}$/i;
const verificationAlias=/^import\+verify-[a-f0-9]{32}@[a-z0-9.-]+\.[a-z]{2,63}$/i;
export function validateEnrollment(input:unknown):EmailEnrollment {
  const e=input as EmailEnrollment;
  if(!e||typeof e.token!=="string"||!digest.test(e.token)||typeof e.address!=="string"||!alias.test(e.address)||typeof e.verificationAddress!=="string"||!verificationAlias.test(e.verificationAddress)||e.address.split("@")[1]!==e.verificationAddress.split("@")[1]||typeof e.expiresAt!=="string"||!Number.isFinite(Date.parse(e.expiresAt)))throw Error("Invalid mailbox enrollment response.");
  return e;
}
export async function enrollEmailMailbox(origin:string,sender:string,invite="",request:typeof fetch=fetch){
  const url=new URL(origin);
  if(url.protocol!=="https:"||url.username||url.password||url.pathname!=="/"||url.search||url.hash)throw Error("Invalid email import endpoint.");
  const response=await request(url.origin+"/v1/enrollment",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({sender:sender.trim(),...(invite.trim()?{invite:invite.trim()}:{})})});
  if(!response.ok)throw Error(response.status===403?(invite.trim()?"Invalid beta invitation.":"Invitation required by this server."):response.status===429?"Mailbox enrollment is temporarily full.":response.status===400?"Enter a valid email address.":"Mailbox enrollment unavailable ("+response.status+").");
  return validateEnrollment(await response.json());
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
    async mailbox():Promise<EmailMailbox>{
      const m=await (await call("/v1/mailbox")).json() as EmailMailbox;
      if(!m||typeof m.address!=="string"||!/^\S+@\S+$/.test(m.address)||typeof m.verified!=="boolean")throw Error("Invalid mailbox response.");
      return m;
    },
    async revoke(){await call("/v1/mailbox","DELETE");},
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
