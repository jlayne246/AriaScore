// Account API is opt-in and uses Firebase's authenticated account lookup.
// The client API key identifies the project; it is not a credential.
import {digest} from './enrollment.mjs';
const PROJECT='ariascore-cloud';
const stmt=(env,sql,...args)=>env.MAILBOX_DB.prepare(sql).bind(...args);
const boxOf=(row,env)=>row?{id:row.id,sender:row.sender,dynamic:true,verified:true,address:`import+${row.id}@${env.IMPORT_DOMAIN}`}:undefined;
export const accountEnabled=env=>env.ACCOUNT_AUTH_ENABLED==='true' && !!env.MAILBOX_DB && !!env.FIREBASE_WEB_API_KEY;
const randomHex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export async function authenticateAccount(request,env,lookup=fetch){
  if(!accountEnabled(env))return undefined;
  const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/)?.[1];
  if(!token||token.length>8192)return undefined;
  // Reject wrong-project and anonymous tokens before making a network request.
  // These claims are NOT trusted until Firebase validates the same token.
  let claims;
  try{claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));}catch{return undefined;}
  const now=Math.floor(Date.now()/1000);
  if(claims?.aud!==PROJECT||claims.iss!==`https://securetoken.google.com/${PROJECT}`||
    typeof claims.sub!=='string'||!claims.sub||claims.sub.length>128||
    !Number.isInteger(claims.exp)||claims.exp<=now||!Number.isInteger(claims.iat)||claims.iat>now||
    !Number.isInteger(claims.auth_time)||claims.auth_time>now||
    !['password','google.com','apple.com'].includes(claims.firebase?.sign_in_provider))return undefined;
  const url=new URL('https://identitytoolkit.googleapis.com/v1/accounts:lookup');
  url.searchParams.set('key',env.FIREBASE_WEB_API_KEY);
  const response=await lookup(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),redirect:'error',signal:AbortSignal.timeout(5000)});
  if(response.status===400||response.status===401||response.status===403)return undefined;
  if(!response.ok)throw Error('Identity service unavailable');
  const data=await response.json();
  const user=data?.users?.length===1?data.users[0]:undefined;
  if(!user||user.localId!==claims.sub||user.disabled||user.emailVerified!==true)return undefined;
  // Respect account revocation and password changes when Firebase returns validSince.
  if(user.validSince!==undefined&&(!/^\d+$/.test(String(user.validSince))||claims.auth_time<Number(user.validSince)))return undefined;
  return {uid:user.localId};
}
export async function accountMailbox(uid,env){
  return boxOf(await stmt(env,'SELECT id,sender FROM mailboxes WHERE account_uid=? AND revoked_at IS NULL AND verified_at IS NOT NULL',uid).first(),env);
}
export async function claimMailbox(uid,accessKey,env){
  if(typeof accessKey!=='string'||!/^[a-f0-9]{64}$/.test(accessKey))return undefined;
  const hash=await digest(accessKey);
  // Proof of existing mailbox ownership is its secret, not an email address.
  // Claim and retire the old bearer key in one statement. No claim by email.
  const result=await stmt(env,`UPDATE mailboxes SET account_uid=?,token_hash=?
    WHERE token_hash=? AND verified_at IS NOT NULL AND revoked_at IS NULL AND account_uid IS NULL
    AND NOT EXISTS (SELECT 1 FROM mailboxes WHERE account_uid=? AND revoked_at IS NULL)`,
    uid,await digest(randomHex()),hash,uid).run();
  if(!result.meta.changes)return undefined;
  return accountMailbox(uid,env);
}
export async function readClaim(request){
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return undefined;
  const reader=request.body?.getReader();if(!reader)return undefined;
  let size=0;const decoder=new TextDecoder();let body='';
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512){await reader.cancel();return undefined;}body+=decoder.decode(value,{stream:true});}
  try{return JSON.parse(body+decoder.decode())?.accessKey;}catch{return undefined;}
}
