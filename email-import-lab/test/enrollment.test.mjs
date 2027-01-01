import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {enroll,digest,lookupToken,handleDynamic,authenticatedSender,reserve,revoke,candidate,cleanupEnrollment} from '../src/enrollment.mjs';
const schema=readFileSync(new URL('../migrations/0001_mailboxes.sql',import.meta.url),'utf8');
function setup(){
  const db=new DatabaseSync(':memory:');db.exec(schema);db.exec(readFileSync(new URL('../migrations/0002_enrollment_rate.sql',import.meta.url),'utf8'));
  const env={IMPORT_DOMAIN:'example.invalid',SELF_SERVICE_ENABLED:'true',ENROLLMENT_INVITE:'test-only-invitation-0123456789',MAILBOX_DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args);},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};}};}}};
  return {env,db};
}
const request=(sender,invite='test-only-invitation-0123456789')=>new Request('https://example.invalid/v1/enrollment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sender,invite})});
const parsed=(sender,auth='mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass (p=none) header.from=example.com')=>({from:{address:sender},headers:[{key:'authentication-results',value:auth},{key:'from',value:sender}],attachments:[]});
async function provision(env,sender='alice@example.com'){const r=await enroll(request(sender),env);assert.equal(r.status,201);return r.json();}
async function verify(env,p,sender='alice@example.com'){return handleDynamic(parsed(sender),{to:p.verificationAddress,from:sender},env);}
test('enrollment disabled by default; token only stored hashed; verification one-time and subject-free',async()=>{
 const {env,db}=setup();env.SELF_SERVICE_ENABLED='false';assert.equal((await enroll(request('alice@example.com'),env)).status,503);env.SELF_SERVICE_ENABLED='true';
 const p=await provision(env),hash=await digest(p.token);assert.equal(db.prepare('SELECT token_hash FROM mailboxes').get().token_hash,hash);assert.equal((await lookupToken(hash,env)).verified,false);
 assert.equal(await candidate({to:p.address,from:'alice@example.com'},env),false);
 assert.equal(await candidate({to:p.verificationAddress,from:'alice@example.com'},env),true);
 assert.equal(await verify(env,p,'bob@example.com'),undefined);
 assert.deepEqual(await verify(env,p),{verification:true});assert.equal(await verify(env,p),undefined);
 assert.equal((await lookupToken(hash,env)).verified,true);assert.equal(await candidate({to:p.address,from:'alice@example.com'},env),true);
});
test('two mailboxes are isolated, sender mismatch and revocation fail closed',async()=>{
 const {env}=setup(),a=await provision(env),b=await provision(env,'bob@example.com');await verify(env,a);await verify(env,b,'bob@example.com');
 const boxA=await lookupToken(await digest(a.token),env),boxB=await lookupToken(await digest(b.token),env);assert.notEqual(boxA.id,boxB.id);
 assert.equal(await handleDynamic(parsed('alice@example.com'),{to:b.address,from:'alice@example.com'},env),undefined);
 assert.equal((await handleDynamic(parsed('bob@example.com'),{to:b.address,from:'bob@example.com'},env)).id,boxB.id);
 assert.equal(await reserve(boxA,9,env),true);assert.equal(await reserve(boxA,2,env),false);assert.equal(await reserve(boxB,2,env),true);
 await revoke(boxA,env);assert.equal(await lookupToken(await digest(a.token),env),undefined);assert.equal(await reserve(boxA,1,env),false);
});
test('rejects spoofed auth headers, duplicate From, failed DMARC, envelope mismatch, missing/aligned domain',()=>{
 const sender='alice@example.com',m={from:sender};
 assert.equal(authenticatedSender(parsed(sender),m),sender);
 for(const auth of ['evil.test; dmarc=pass header.from=example.com','mx.cloudflare.net; dmarc=fail header.from=example.com','mx.cloudflare.net; dmarc=pass header.from=evil.com','mx.cloudflare.net; dmarc=pass','mx.cloudflare.net; spf=pass (dmarc=pass header.from=example.com)','mx.cloudflare.net; dmarc=pass header.from=example.com; dmarc=fail']){
   const p=parsed(sender,auth);p.headers.push({key:'authentication-results',value:'mx.cloudflare.net; dmarc=pass header.from=example.com'});assert.equal(authenticatedSender(p,m),undefined);
 }
 const dup=parsed(sender);dup.headers.push({key:'from',value:sender});assert.equal(authenticatedSender(dup,m),undefined);
 assert.equal(authenticatedSender(parsed(sender),{from:'bob@example.com'}),undefined);
});
test('challenge expiry, daily cap and cleanup',async()=>{
 const {env,db}=setup();const p=await provision(env);db.prepare('UPDATE mailboxes SET expires_at=0').run();assert.equal(await verify(env,p),undefined);assert.equal(await lookupToken(await digest(p.token),env),undefined);
 for(let i=0;i<9;i++)await provision(env,'user'+i+'@example.com');assert.equal((await enroll(request('overflow@example.com'),env)).status,429);
 db.prepare('UPDATE mailboxes SET created_at=0,expires_at=0').run();await cleanupEnrollment(env);assert.equal(db.prepare('SELECT count(*) AS n FROM mailboxes').get().n,0);
});

test('beta enrollment requires a configured secret and correct invitation',async()=>{
 const {env,db}=setup();delete env.ENROLLMENT_INVITE;assert.equal((await enroll(request('alice@example.com'),env)).status,503);
 env.ENROLLMENT_INVITE='test-only-invitation-0123456789';assert.equal((await enroll(request('alice@example.com','wrong'),env)).status,403);
 assert.equal(db.prepare('SELECT count(*) AS n FROM mailboxes').get().n,0);
 await provision(env);assert.equal(db.prepare('SELECT count(*) AS n FROM mailboxes').get().n,1);
});

const openRequest=(sender,ip='192.0.2.1')=>new Request('https://example.invalid/v1/enrollment',{method:'POST',headers:{'Content-Type':'application/json',...(ip?{'CF-Connecting-IP':ip}:{})},body:JSON.stringify({sender})});
test('open enrollment requires a private rate secret, not a user invitation',async()=>{
 const {env,db}=setup();env.OPEN_ENROLLMENT_ENABLED='true';delete env.ENROLLMENT_INVITE;
 assert.equal((await enroll(openRequest('alice@example.com'),env)).status,503);
 env.ENROLLMENT_RATE_SECRET='server-only-rate-secret-0123456789';
 assert.equal((await enroll(openRequest('alice@example.com',''),env)).status,503);
 const r=await enroll(openRequest('alice@example.com'),env);assert.equal(r.status,201);
 const p=await r.json();assert.equal((await lookupToken(await digest(p.token),env)).verified,false);
 const row=db.prepare('SELECT enrollment_rate_key FROM mailboxes').get();assert.match(row.enrollment_rate_key,/^[a-f0-9]{64}$/);
 assert.equal((await enroll(openRequest('alice@example.com','192.0.2.2'),env)).status,429);
 await verify(env,p);
 assert.equal((await enroll(openRequest('alice@example.com','192.0.2.2'),env)).status,201);
 assert.equal((await enroll(openRequest('alice@example.com','192.0.2.3'),env)).status,429);
});
test('open enrollment rate caps apply across senders; quota identity is cleared after 24h',async()=>{
 const {env,db}=setup();env.OPEN_ENROLLMENT_ENABLED='true';env.ENROLLMENT_RATE_SECRET='server-only-rate-secret-0123456789';
 for(let i=0;i<4;i++)assert.equal((await enroll(openRequest('user'+i+'@example.com'),env)).status,201);
 assert.equal((await enroll(openRequest('overflow@example.com'),env)).status,429);
 assert.equal((await enroll(openRequest('other@example.com','192.0.2.2'),env)).status,201);
 db.prepare('UPDATE mailboxes SET created_at=0,verified_at=1').run();
 await cleanupEnrollment(env);
 assert.equal(db.prepare('SELECT count(*) n FROM mailboxes WHERE enrollment_rate_key IS NOT NULL').get().n,0);
});
