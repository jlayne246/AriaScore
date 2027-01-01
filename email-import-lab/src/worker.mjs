import PostalMime from "postal-mime";
import {accountEnabled,authenticateAccount,accountMailbox,claimMailbox,readClaim} from "./account.mjs";
import {enroll,lookupToken,isDynamicRecipient,handleDynamic,reserve,revoke,cleanupEnrollment,candidate} from "./enrollment.mjs";

export const MAX_PDF = 10 * 1024 * 1024;
const MAX_MESSAGE = 16 * 1024 * 1024;
const MAX_PENDING = 25;
const TTL = 7 * 86400_000;
const hex64 = /^[a-f0-9]{64}$/;
const hex32 = /^[a-f0-9]{32}$/;
const address = /^[^\s@]+@[^\s@]+$/;
const enc = new TextEncoder();

export async function sha256(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), x=>x.toString(16).padStart(2,"0")).join("");
}
function equal(a,b) {
  if(a.length!==b.length) return false;
  let diff=0;
  for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function mailboxes(env) {
  const data=JSON.parse(env.LAB_MAILBOXES || "[]");
  if(!Array.isArray(data)||data.length>5) throw Error("Invalid lab configuration");
  const seen=new Set(), tokens=new Set();
  for(const box of data){
    if(!hex32.test(box.id)||!hex64.test(box.tokenSha256)||typeof box.sender!=="string"||!address.test(box.sender)||seen.has(box.id)||tokens.has(box.tokenSha256)) throw Error("Invalid lab configuration");
    if(box.recipient!==undefined&&(!address.test(box.recipient)||!hex32.test(box.subjectTag||"")))throw Error("Fixed receiver requires a private subject code");
    seen.add(box.id);tokens.add(box.tokenSha256);
  }
  return data;
}
function recipientOf(box,env){return box.address||box.recipient||box.id+"@"+env.IMPORT_DOMAIN;}
function prefix(box){return "pending/"+box.id+"/";}
function key(box,id){return prefix(box)+id;}
function nameOf(value){
  const cleaned=String(value||"Email score.pdf").replace(/[/\\<>:"|?*\x00-\x1f\x7f]/g,"_").trim().slice(0,120);
  return cleaned.replace(/\.pdf$/i,"")+".pdf";
}
function isPdf(bytes) {
  return bytes.length>=5&&bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45;
}
const expired=o=>Date.now()-o.uploaded.getTime()>=TTL;
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function json(data,status=200){return Response.json(data,{status,headers});}
async function authenticate(request,env){
  const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(!token) return undefined;
  const hash=await sha256(enc.encode(token));
  return mailboxes(env).find(m=>equal(hash,m.tokenSha256)) || await lookupToken(hash,env);
}
async function list(env,box){
  const page=await env.IMPORTS.list({prefix:prefix(box),limit:100,include:["customMetadata"]});
  if(page.truncated) throw Error("Mailbox exceeds lab bounds");
  return page.objects.filter(o=>!expired(o));
}
export async function receive(message,env,stage=()=>{}){
  stage("mailbox_config");
  const reject=()=>message.setReject("Import not accepted. Check lab address, sender, size, and available space.");
  const configured=mailboxes(env);
  stage("sender_recipient");
  const dynamic=isDynamicRecipient(message.to,env);
  const candidates=configured.filter(m=>message.to.toLowerCase()===recipientOf(m,env).toLowerCase()&&message.from.toLowerCase()===m.sender.toLowerCase());
  if((!dynamic&&!candidates.length)||!Number.isFinite(message.rawSize)||message.rawSize>MAX_MESSAGE){reject();return;}
  if(dynamic&&message.to.toLowerCase().startsWith("import+verify-")&&message.rawSize>64*1024){reject();return;}
  if(dynamic&&!await candidate(message,env)){reject();return;}
  stage("mime_parse");
  const parsed=await PostalMime.parse(message.raw,{maxNestingDepth:20,maxHeadersSize:64*1024});
  let box;
  if(dynamic){
    stage("dynamic_auth");
    box=await handleDynamic(parsed,message,env);
    if(!box){reject();return;}
    if(box.verification)return;
  }else{
    stage("subject_check");
    const matches=candidates.filter(m=>!m.recipient||equal(parsed.subject||"",m.subjectTag));
    if(matches.length!==1){reject();return;}
    box=matches[0];
  }
  stage("attachment_validation");
  const files=[];
  for(const a of parsed.attachments||[]){
    if(a.mimeType!=="application/pdf")continue;
    const bytes=new Uint8Array(a.content);
    if(!isPdf(bytes)||bytes.length>MAX_PDF){reject();return;}
    stage("attachment_hash");
    const id=await sha256(bytes);
    if(!files.some(f=>f.id===id))files.push({bytes,id,name:nameOf(a.filename)});
  }
  if(files.length===0||files.length>3){reject();return;}
  stage("r2_list");
  const pending=await list(env,box);
  if(pending.length+files.filter(f=>!pending.some(o=>o.key===key(box,f.id))).length>MAX_PENDING){reject();return;}
  stage("quota_reservation");
  if(!await reserve(box,files.length,env)){reject();return;}
  stage("r2_write");
  for(const f of files){
    // Re-delivery of an identical pending PDF does not overwrite or extend its retention.
    await env.IMPORTS.put(key(box,f.id),f.bytes,{onlyIf:{etagDoesNotMatch:"*"},httpMetadata:{contentType:"application/pdf"},customMetadata:{name:f.name}});
  }
}
export async function api(request,env){
  let path=new URL(request.url).pathname;
  let box;
  if(path.startsWith("/v2/")){
    if(!accountEnabled(env))return json({error:"Account access disabled"},503);
    const account=await authenticateAccount(request,env);
    if(!account)return json({error:"Unauthorized"},401);
    if(path==="/v2/mailbox/claim"&&request.method==="POST"){
      const claimed=await claimMailbox(account.uid,await readClaim(request),env);
      if(!claimed)return json({error:"Mailbox cannot be linked"},409);
      return json({address:recipientOf(claimed,env),verified:true},201);
    }
    box=await accountMailbox(account.uid,env);
    if(!box)return json({error:"No linked mailbox"},404);
    path=path.replace(/^\/v2\//,"/v1/");
  }else{
    if(request.method==="POST"&&path==="/v1/enrollment")return enroll(request,env);
    box=await authenticate(request,env);
    if(!box)return json({error:"Unauthorized"},401);
  }
  if(path==="/v1/mailbox"&&request.method==="GET")return json({address:recipientOf(box,env),verified:!box.dynamic||box.verified});
  if(path==="/v1/mailbox"&&request.method==="DELETE"&&box.dynamic){
    await revoke(box,env);
    // Revoke access before deleting blobs; lifecycle expiry is a fallback if interrupted.
    const page=await env.IMPORTS.list({prefix:prefix(box),limit:100});
    if(page.objects.length)await env.IMPORTS.delete(page.objects.map(o=>o.key));
    return new Response(null,{status:204,headers});
  }
  if(box.dynamic&&!box.verified)return json({error:"Sender verification required"},403);
  if(request.method==="GET"&&path==="/v1/inbox"){
    const files=(await list(env,box)).map(o=>({id:o.key.slice(prefix(box).length),name:o.customMetadata?.name||"Email score.pdf",bytes:o.size,receivedAt:o.uploaded.toISOString()}));
    return json({address:recipientOf(box,env),...(box.recipient?{subjectCode:box.subjectTag}:{}),files});
  }
  const id=path.match(/^\/v1\/inbox\/([a-f0-9]{64})$/)?.[1];
  if(!id)return json({error:"Not found"},404);
  if(request.method==="GET"){
    const object=await env.IMPORTS.get(key(box,id));
    if(!object||expired(object))return json({error:"Not found"},404);
    return new Response(object.body,{headers:{...headers,"Content-Type":"application/pdf","Content-Length":String(object.size),"Content-Disposition":"attachment"}});
  }
  if(request.method==="DELETE"){
    await env.IMPORTS.delete(key(box,id)); // Idempotent acknowledgment after durable local save.
    return new Response(null,{status:204,headers});
  }
  return json({error:"Method not allowed"},405);
}
export async function purge(env){
  let cursor;
  do{
    const page=await env.IMPORTS.list({prefix:"pending/",limit:100,cursor});
    const dead=page.objects.filter(expired).map(o=>o.key);
    if(dead.length)await env.IMPORTS.delete(dead);
    cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
}
export default {
  async email(message,env){
    let stage="start";
    try { await receive(message,env,value=>{stage=value;}); }
    catch(error){
      // Fixed diagnostic fields only. Never log addresses, subjects, credentials, object keys or exception messages.
      const kind=error instanceof SyntaxError?"syntax":error instanceof TypeError?"type":"other";
      console.error(JSON.stringify({event:"email_import_failure",stage,kind}));
      message.setReject("Temporary import failure. Please retry later.");
    }
  },
  async fetch(request,env){try{return await api(request,env);}catch{return json({error:"Import service unavailable"},503);}},
  async scheduled(_event,env){await purge(env);await cleanupEnrollment(env);}
};

