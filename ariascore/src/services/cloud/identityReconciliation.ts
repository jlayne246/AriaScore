import {sameScoreContent,type ScorePayload} from "./scorePayload";
export interface LocalCandidate {id:number;cloudId:string;payload:ScorePayload}
export interface RemoteCandidate {id:string;payload:ScorePayload}
export function fingerprintKey(blob:ScorePayload["blob"]):string{return blob.sha256+":"+blob.bytes;}
/** No title-only matching, no one-to-many joins, no overwriting differing metadata. */
export function exactIdentityMatches(local:LocalCandidate[],remote:RemoteCandidate[]){
 const byHash=new Map<string,RemoteCandidate[]>(),localCounts=new Map<string,number>();
 for(const r of remote){const k=fingerprintKey(r.payload.blob);byHash.set(k,[...(byHash.get(k)??[]),r]);}
 for(const l of local){const k=fingerprintKey(l.payload.blob);localCounts.set(k,(localCounts.get(k)??0)+1);}
 return local.flatMap(l=>{
  const k=fingerprintKey(l.payload.blob),matches=byHash.get(k)??[];
  return localCounts.get(k)===1&&matches.length===1&&sameScoreContent(l.payload,matches[0].payload)?[{local:l,remote:matches[0]}]:[];
 });
}
