import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {authenticateAccount,accountMailbox,claimMailbox,readClaim} from '../src/account.mjs';
import {digest,lookupToken} from '../src/enrollment.mjs';
const now=()=>Math.floor(Date.now()/1000);
const claims=()=>({aud:'ariascore-cloud',iss:'https://securetoken.google.com/ariascore-cloud',sub:'uid-a',exp:now()+3600,iat:now(),auth_time:now(),firebase:{sign_in_provider:'google.com'}});
const token=c=>['eyJhbGciOiJSUzI1NiJ9',Buffer.from(JSON.stringify(c)).toString('base64url'),'signature'].join('.');
const request=c=>new Request('https://example.invalid/v2/mailbox',{headers:{Authorization:'Bearer '+token(c)}});
const setup=()=>{
 const db=new DatabaseSync(':memory:');
 for(const name of ['0001_mailboxes.sql','0002_enrollment_rate.sql','0003_account_identity.sql'])db.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const env={IMPORT_DOMAIN:'example.invalid',ACCOUNT_AUTH_ENABLED:'true',FIREBASE_WEB_API_KEY:'test-key',MAILBOX_DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args);},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};}};}}};
 return {env,db};
};
const success=u=>async(url,options)=>{
 assert.equal(url.hostname,'identitytoolkit.googleapis.com');
 assert.equal(url.searchParams.get('key'),'test-key');
 assert.equal(options.method,'POST');
 assert.ok(JSON.parse(options.body).idToken);
 return Response.json({users:[{localId:'uid-a',emailVerified:true,...u}]});
};
test('account lookup only trusts successfully validated verified Firebase user',async()=>{
 const {env}=setup();
 assert.deepEqual(await authenticateAccount(request(claims()),env,success()),{uid:'uid-a'});
 for(const u of [{localId:'uid-b'},{disabled:true},{emailVerified:false},{validSince:String(now()+1)}])assert.equal(await authenticateAccount(request(claims()),env,success(u)),undefined);
 assert.equal(await authenticateAccount(request(claims()),env,async()=>new Response(null,{status:400})),undefined);
 await assert.rejects(authenticateAccount(request(claims()),env,async()=>new Response(null,{status:503})));
});
test('wrong project, expiry, anonymous tokens and disabled feature never call lookup',async()=>{
 const {env}=setup();const fail=()=>assert.fail('unexpected lookup');
 for(const c of [{aud:'wrong'},{iss:'wrong'},{exp:now()-1},{iat:now()+60},{firebase:{sign_in_provider:'anonymous'}},{sub:''}])assert.equal(await authenticateAccount(request({...claims(),...c}),env,fail),undefined);
 env.ACCOUNT_AUTH_ENABLED='false';assert.equal(await authenticateAccount(request(claims()),env,fail),undefined);
});
test('claim preserves alias, retires legacy key, limits one mailbox per account, isolates UID',async()=>{
 const {env,db}=setup();
 const insert=async(id,key,verified)=>db.prepare('INSERT INTO mailboxes(id,token_hash,sender,created_at,expires_at,verified_at) VALUES(?,?,?,?,?,?)').run(id,await digest(key),'sender@example.com',1,Date.now()+100000,verified);
 const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64),id='1'.repeat(32);
 await insert(id,a,1);await insert('2'.repeat(32),b,1);await insert('3'.repeat(32),c,null);
 assert.ok(await lookupToken(await digest(a),env));
 assert.equal(await claimMailbox('uid-a',c,env),undefined);
 assert.equal(await claimMailbox('uid-a','d'.repeat(64),env),undefined);
 assert.equal((await claimMailbox('uid-a',a,env)).address,'import+'+id+'@example.invalid');
 assert.equal(await lookupToken(await digest(a),env),undefined);
 assert.equal(await claimMailbox('uid-b',a,env),undefined);
 assert.equal(await claimMailbox('uid-a',b,env),undefined);
 assert.equal(await accountMailbox('uid-b',env),undefined);
 assert.equal((await accountMailbox('uid-a',env)).id,id);
 assert.ok(await claimMailbox('uid-b',b,env));
 db.prepare('UPDATE mailboxes SET revoked_at=1 WHERE id=?').run(id);
 assert.equal(await accountMailbox('uid-a',env),undefined);
});
test('claim body bounded and JSON only',async()=>{
 const req=body=>new Request('https://example.invalid/v2/mailbox/claim',{method:'POST',headers:{'Content-Type':'application/json'},body});
 assert.equal(await readClaim(req(JSON.stringify({accessKey:'a'.repeat(64)}))),'a'.repeat(64));
 assert.equal(await readClaim(req('x'.repeat(513))),undefined);
 assert.equal(await readClaim(req('{')),undefined);
});
