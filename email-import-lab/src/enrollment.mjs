// Isolated beta: no registration unless explicitly enabled; no Google APIs.
const DAY = 86400000;
const enc = new TextEncoder();
const idPattern = /^[a-f0-9]{32}$/;
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i;
const MAX_BOXES=20, MAX_ENROLLMENTS_PER_DAY=10, MAX_DAILY_FILES=10;
const MAX_PER_NETWORK=4,MAX_PER_SENDER=2;
const randomHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b=>b.toString(16).padStart(2,'0')).join('');
export const digest = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))), b=>b.toString(16).padStart(2,'0')).join('');
const stmt=(env,sql,...args)=>env.MAILBOX_DB.prepare(sql).bind(...args);
const alias=(id,env)=>`import+${id}@${env.IMPORT_DOMAIN}`;
const enabled=env=>env.SELF_SERVICE_ENABLED==='true' && !!env.MAILBOX_DB;
const validSecret=s=>typeof s==='string'&&s.length>=24;
const openMode=env=>env.OPEN_ENROLLMENT_ENABLED==='true';
async function networkRateKey(request,env){
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip||ip.length>64||!/^[a-f0-9:.]+$/i.test(ip))return undefined;
  // Keyed pseudonym; never store the raw connecting IP or expose the key.
  const key=await crypto.subtle.importKey('raw',enc.encode(env.ENROLLMENT_RATE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=await crypto.subtle.sign('HMAC',key,enc.encode(ip.toLowerCase()));
  return Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,'0')).join('');
}
export const isDynamicRecipient=(value,env)=>{const addr=String(value||'').toLowerCase();return addr.endsWith('@'+env.IMPORT_DOMAIN)&&/^import\+(?:verify-)?[a-f0-9]{32}$/.test(addr.split('@')[0]);};
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const normalized=s=>typeof s==='string'?s.trim().toLowerCase():'';
export async function enroll(request,env){
  if(!enabled(env)||!(openMode(env)?validSecret(env.ENROLLMENT_RATE_SECRET):validSecret(env.ENROLLMENT_INVITE)))return response({error:'Enrollment disabled'},503);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return response({error:'JSON required'},415);
  // Read a small bounded request, including when Content-Length is absent.
  const reader=request.body?.getReader(); if(!reader)return response({error:'Invalid request'},400);
  let size=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024){await reader.cancel();return response({error:'Request too large'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
  let payload;try{payload=JSON.parse(new TextDecoder().decode(bytes));}catch{return response({error:'Invalid request'},400);}
  const open=openMode(env);
  if(!open){
    const invite=payload?.invite;
    if(typeof invite!=='string'||invite.length>256)return response({error:'Invalid beta invitation'},403);
    const [actual,expected]=await Promise.all([digest(invite),digest(env.ENROLLMENT_INVITE)]);
    let diff=0;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);
    if(diff!==0)return response({error:'Invalid beta invitation'},403);
  }
  const sender=normalized(payload?.sender);if(sender.length>254||!emailPattern.test(sender))return response({error:'Invalid sender'},400);
  const now=Date.now(),id=randomHex(16),token=randomHex(32),challenge=randomHex(16);
  // Single atomic statement enforces both limits under concurrent enrollment.
  let result;
  if(open){
    const network=await networkRateKey(request,env);
    if(!network)return response({error:'Enrollment temporarily unavailable'},503);
    // All limits share the same atomic insert. Pending challenges can expire;
    // verified mailboxes do not require invitations. Existing legacy rows still count.
    result=await stmt(env,`INSERT INTO mailboxes(id,token_hash,sender,challenge_hash,created_at,expires_at,enrollment_rate_key)
      SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM mailboxes WHERE revoked_at IS NULL AND (verified_at IS NOT NULL OR expires_at>?)) < ?
      AND (SELECT COUNT(*) FROM mailboxes WHERE created_at>=?) < ?
      AND (SELECT COUNT(*) FROM mailboxes WHERE enrollment_rate_key=? AND created_at>=?) < ?
      AND (SELECT COUNT(*) FROM mailboxes WHERE sender=? AND created_at>=?) < ?
      AND NOT EXISTS (SELECT 1 FROM mailboxes WHERE sender=? AND verified_at IS NULL AND revoked_at IS NULL AND expires_at>?)`,id,await digest(token),sender,await digest(challenge),now,now+30*60000,network,now,MAX_BOXES,now-DAY,MAX_ENROLLMENTS_PER_DAY,network,now-DAY,MAX_PER_NETWORK,sender,now-DAY,MAX_PER_SENDER,sender,now).run();
  }else result=await stmt(env,`INSERT INTO mailboxes(id,token_hash,sender,challenge_hash,created_at,expires_at)
    SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM mailboxes WHERE revoked_at IS NULL AND (verified_at IS NOT NULL OR expires_at>?)) < ?
    AND (SELECT COUNT(*) FROM mailboxes WHERE created_at>=?) < ?`,id,await digest(token),sender,await digest(challenge),now,now+30*60000,now,MAX_BOXES,now-DAY,MAX_ENROLLMENTS_PER_DAY).run();
  if(!result.meta.changes)return response({error:'Enrollment temporarily full'},429);
  return response({token,verificationAddress:alias('verify-'+challenge,env),address:alias(id,env),expiresAt:new Date(now+30*60000).toISOString()},201);
}
export async function lookupToken(hash,env){
  if(!env.MAILBOX_DB)return undefined;
  const row=await stmt(env,'SELECT id,sender,verified_at,expires_at FROM mailboxes WHERE token_hash=? AND revoked_at IS NULL',hash).first();
  if(!row||(!row.verified_at&&row.expires_at<=Date.now()))return undefined;
  return {id:row.id,sender:row.sender,verified:!!row.verified_at,dynamic:true,address:alias(row.id,env)};
}
// Only the first Authentication-Results field is trusted on the Cloudflare MX
// path. Accept a conservative RFC8601 subset; fail closed on ambiguous syntax.
function clauses(value){
  if(typeof value!=='string'||value.length>8192)return [];
  let depth=0,quoted=false,escaped=false,part='',out=[];
  for(const c of value){
    if(escaped){if(!depth)part+=c;escaped=false;continue;}
    if(c==='\\'&&(quoted||depth)){escaped=true;continue;}
    if(!quoted&&c==='('){depth++;if(depth===1)part+=' ';continue;}
    if(!quoted&&c===')'){if(!depth)return [];depth--;continue;}
    if(depth)continue;
    if(c==='"'){quoted=!quoted;part+=c;continue;}
    if(c===';'&&!quoted){out.push(part.trim());part='';continue;}
    part+=c;
  }
  if(depth||quoted||escaped)return [];
  out.push(part.trim());return out;
}
export function authenticatedSender(parsed,message){
  const fields=parsed.headers||[];
  if(fields.filter(h=>h.key.trim().toLowerCase()==='from').length!==1)return undefined;
  const sender=normalized(parsed.from?.address);
  if(!emailPattern.test(sender)||sender!==normalized(message.from))return undefined;
  const first=fields.find(h=>h.key.trim().toLowerCase()==='authentication-results');
  if(!first||first.key.toLowerCase()!=='authentication-results')return undefined;
  const [auth,...results]=clauses(first.value);
  if(!/^mx\.cloudflare\.net(?:\s+1)?$/i.test(auth||''))return undefined;
  const dmarc=results.filter(s=>/^dmarc\s*=/i.test(s));
  if(dmarc.length!==1||!/^dmarc\s*=\s*pass(?:\s|$)/i.test(dmarc[0]))return undefined;
  // Require explicit DMARC header.from to agree with the parsed sender domain.
  // Some providers may be rejected by this intentionally conservative beta.
  const domains=[...dmarc[0].matchAll(/(?:^|\s)header\.from\s*=\s*(?:"([a-z0-9.-]+)"|([a-z0-9.-]+))(?=\s|$)/gi)];
  if(domains.length!==1||normalized(domains[0][1]||domains[0][2])!==sender.split('@')[1])return undefined;
  return sender;
}
export async function handleDynamic(parsed,message,env){
  if(!env.MAILBOX_DB)return undefined;
  const local=message.to.toLowerCase().split('@')[0].slice(7),sender=authenticatedSender(parsed,message);
  if(!sender)return undefined;
  if(local.startsWith('verify-')){
    if(!enabled(env)||parsed.attachments?.length)return undefined;
    const challenge=local.slice(7);if(!idPattern.test(challenge))return undefined;
    const now=Date.now();const result=await stmt(env,`UPDATE mailboxes SET verified_at=?,challenge_hash=NULL WHERE challenge_hash=? AND sender=? AND verified_at IS NULL AND revoked_at IS NULL AND expires_at>?`,now,await digest(challenge),sender,now).run();
    return result.meta.changes?{verification:true}:undefined;
  }
  if(!idPattern.test(local))return undefined;
  const box=await stmt(env,'SELECT id,sender FROM mailboxes WHERE id=? AND sender=? AND verified_at IS NOT NULL AND revoked_at IS NULL',local,sender).first();
  return box?{...box,dynamic:true,verified:true,address:alias(box.id,env)}:undefined;
}
export async function reserve(box,count,env){
  if(!box.dynamic)return true;
  const day=new Date().toISOString().slice(0,10);
  const result=await stmt(env,`UPDATE mailboxes SET quota_count=CASE WHEN quota_day=? THEN quota_count+? ELSE ? END,quota_day=? WHERE id=? AND revoked_at IS NULL AND verified_at IS NOT NULL AND (CASE WHEN quota_day=? THEN quota_count ELSE 0 END)+?<=?`,day,count,count,day,box.id,day,count,MAX_DAILY_FILES).run();
  return !!result.meta.changes;
}
export async function revoke(box,env){
  if(!box.dynamic)return false;
  const now=Date.now();await stmt(env,'UPDATE mailboxes SET revoked_at=?,challenge_hash=NULL WHERE id=? AND revoked_at IS NULL',now,box.id).run();return true;
}
export async function cleanupEnrollment(env){
  if(!env.MAILBOX_DB)return;
  await stmt(env,'DELETE FROM mailboxes WHERE created_at<? AND ((verified_at IS NULL AND expires_at<?) OR revoked_at IS NOT NULL)',Date.now()-DAY,Date.now()).run();
  if(openMode(env))await stmt(env,'UPDATE mailboxes SET enrollment_rate_key=NULL WHERE enrollment_rate_key IS NOT NULL AND created_at<?',Date.now()-DAY).run();
}
// Avoid MIME decoding large messages addressed to unknown or inactive aliases.
export async function candidate(message,env){
  if(!env.MAILBOX_DB)return false;
  const local=message.to.toLowerCase().split('@')[0].slice(7),sender=normalized(message.from);
  if(local.startsWith('verify-')){
    if(!enabled(env))return false;
    return !!await stmt(env,'SELECT id FROM mailboxes WHERE challenge_hash=? AND sender=? AND verified_at IS NULL AND revoked_at IS NULL AND expires_at>?',await digest(local.slice(7)),sender,Date.now()).first();
  }
  return !!await stmt(env,'SELECT id FROM mailboxes WHERE id=? AND sender=? AND verified_at IS NOT NULL AND revoked_at IS NULL',local,sender).first();
}
