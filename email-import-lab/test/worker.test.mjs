import test from "node:test";
import assert from "node:assert/strict";
import {receive,api,purge,sha256} from "../src/worker.mjs";
const enc=new TextEncoder(),pdf=enc.encode("%PDF-1.7\nsynthetic\n%%EOF");
const tok="a".repeat(64),tok2="b".repeat(64),id="1".repeat(32),id2="2".repeat(32),domain="lab.example.invalid";
async function setup(){
 const data=new Map();
 const env={IMPORT_DOMAIN:domain,LAB_MAILBOXES:JSON.stringify([{id,sender:"tester@example.com",tokenSha256:await sha256(enc.encode(tok))},{id:id2,sender:"second@example.com",tokenSha256:await sha256(enc.encode(tok2))}]),IMPORTS:{
  async put(key,bytes,options){if(!data.has(key))data.set(key,{key,size:bytes.length,body:bytes,uploaded:new Date(),customMetadata:options.customMetadata});},
  async get(key){return data.get(key);},
  async list({prefix}){return {objects:[...data.values()].filter(o=>o.key.startsWith(prefix)),truncated:false};},
  async delete(keys){for(const key of [].concat(keys))data.delete(key);}
 }};
 return {env,data};
}
function email({sender="tester@example.com",to=id+"@"+domain,bytes=pdf,mime="application/pdf",subject="Test"}={}){
 const raw=enc.encode(["From: "+sender,"To: "+to,"Subject: "+subject,"MIME-Version: 1.0","Content-Type: multipart/mixed; boundary=sample","","--sample","Content-Type: text/plain","","Test","--sample","Content-Type: "+mime,"Content-Disposition: attachment; filename=Score.pdf","Content-Transfer-Encoding: base64","",Buffer.from(bytes).toString("base64"),"--sample--",""].join("\r\n"));
 return {from:sender,to,raw,rawSize:raw.length,rejected:false,setReject(){this.rejected=true;}};
}
const req=(path,token=tok,method="GET")=>new Request("https://lab.example.invalid"+path,{method,headers:{Authorization:"Bearer "+token}});
test("real MIME parsing, deduplication, listing and byte-identical download",async()=>{
 const {env,data}=await setup();const m=email();await receive(m,env);await receive(email(),env);
 assert.equal(m.rejected,false);assert.equal(data.size,1);
 const r=await api(req("/v1/inbox"),env);const items=(await r.json()).files;assert.equal(items.length,1);assert.equal(items[0].name,"Score.pdf");
 const body=await api(req("/v1/inbox/"+items[0].id),env);assert.deepEqual(new Uint8Array(await body.arrayBuffer()),pdf);
});
test("rejects unknown mailbox, sender, non-PDF and spoofed MIME bytes",async()=>{
 const {env,data}=await setup();
 for(const m of [email({to:"other@"+domain}),email({sender:"unknown@example.com"}),email({mime:"text/plain"}),email({bytes:enc.encode("not a PDF")})]){await receive(m,env);assert.equal(m.rejected,true);}
 const m=email();m.rawSize=99e6;await receive(m,env);assert.equal(m.rejected,true);assert.equal(data.size,0);
});
test("authenticated isolation, idempotent deletion, expiry",async()=>{
 const {env,data}=await setup();await receive(email(),env);const hash=await sha256(pdf);
 assert.equal((await api(req("/v1/inbox","c".repeat(64)),env)).status,401);
 assert.equal((await api(req("/v1/inbox/"+hash,tok2),env)).status,404);
 await api(req("/v1/inbox/"+hash,tok2,"DELETE"),env);assert.equal(data.size,1);
 await api(req("/v1/inbox/"+hash,tok,"DELETE"),env);await api(req("/v1/inbox/"+hash,tok,"DELETE"),env);assert.equal(data.size,0);
 await receive(email(),env);[...data.values()][0].uploaded=new Date(Date.now()-8*86400_000);
 assert.equal((await api(req("/v1/inbox/"+hash),env)).status,404);
 assert.equal((await (await api(req("/v1/inbox"),env)).json()).files.length,0);await purge(env);assert.equal(data.size,0);
});

test("fixed Worker address requires correct sender and private subject",async()=>{
 const {env,data}=await setup();const boxes=JSON.parse(env.LAB_MAILBOXES),recipient="worker@example.invalid",subjectTag="f".repeat(32);
 boxes[0].recipient=recipient;boxes[0].subjectTag=subjectTag;env.LAB_MAILBOXES=JSON.stringify(boxes);
 const missing=email({to:recipient});await receive(missing,env);assert.equal(missing.rejected,true);
 const good=email({to:recipient,subject:subjectTag});await receive(good,env);assert.equal(good.rejected,false);assert.equal(data.size,1);
 const result=await (await api(req("/v1/inbox"),env)).json();assert.equal(result.subjectCode,subjectTag);assert.equal(result.address,recipient);
});
