import AsyncStorage from "@react-native-async-storage/async-storage";
import type {CloudQuota} from "./types";
import {bulkOutcome,type BulkProgress,type BulkOutcome} from "./bulkUpload";
type Association={accountId:string;rootId:string};
export interface UploadReceipt {
  at:number; scope:"entire"|"selected"; outcome:BulkOutcome;
  done:number;total:number;published:number;unchanged:number;skipped:number;
}
export interface CachedQuota {at:number;quota:CloudQuota}
const key=(b:Association,kind:string)=>"ariascore.cloud.activity.v1:"+JSON.stringify([b.accountId,b.rootId,kind]);
export async function rememberUpload(b:Association,scope:UploadReceipt["scope"],p:BulkProgress){
  const receipt:UploadReceipt={at:Date.now(),scope,outcome:bulkOutcome(p),done:p.done,total:p.total,published:p.published,unchanged:p.unchanged,skipped:p.skipped};
  await AsyncStorage.setItem(key(b,"upload"),JSON.stringify(receipt));
}
export async function rememberQuota(b:Association,quota:CloudQuota){
  if(quota.usedBytes===undefined&&quota.limitBytes===undefined)return;
  await AsyncStorage.setItem(key(b,"quota"),JSON.stringify({at:Date.now(),quota}));
}
export async function readCloudActivity(b:Association):Promise<{upload?:UploadReceipt;storage?:CachedQuota}>{
  const [u,q]=await Promise.all([AsyncStorage.getItem(key(b,"upload")),AsyncStorage.getItem(key(b,"quota"))]);
  return {upload:u?JSON.parse(u) as UploadReceipt:undefined,storage:q?JSON.parse(q) as CachedQuota:undefined};
}

export interface InboxReceipt {at:number;fileName:string;status:"processed"|"failed";detail?:string}
const inboxListeners=new Set<(count:number)=>void>();
export function subscribeInboxImports(listener:(count:number)=>void){inboxListeners.add(listener);return ()=>{inboxListeners.delete(listener);};}
export function notifyInboxImports(count:number){if(count>0)for(const listener of inboxListeners)try{listener(count);}catch{}}
export async function readInboxHistory(b:Association):Promise<InboxReceipt[]>{
 const raw=await AsyncStorage.getItem(key(b,"inbox"));return raw?JSON.parse(raw) as InboxReceipt[]:[];
}
export async function rememberInboxResult(b:Association,receipt:InboxReceipt){
 const previous=await readInboxHistory(b);
 await AsyncStorage.setItem(key(b,"inbox"),JSON.stringify([receipt,...previous].slice(0,100)));
}
