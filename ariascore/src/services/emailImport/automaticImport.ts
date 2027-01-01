import AsyncStorage from "@react-native-async-storage/async-storage";
import {ENABLE_INTERNAL_FEATURES} from "../../../config/build";
import {createEmailImportClient,type EmailImportClient,type EmailImportItem} from "./client";
import {loadMailbox} from "./mailboxStorage";
import {importEmailPdf} from "./localImport";

const preference="ariascore.email-import.automatic.v1";
const endpoint=process.env.EXPO_PUBLIC_EMAIL_IMPORT_API_URL;
export async function automaticEmailImportsEnabled(){return await AsyncStorage.getItem(preference)==="true";}
const requests=new Set<()=>void>();
export function requestAutomaticEmailImport(){for(const listener of requests)try{listener();}catch{}}
export function subscribeAutomaticEmailImportRequest(listener:()=>void){
 requests.add(listener);return ()=>{requests.delete(listener);};
}
export async function setAutomaticEmailImports(enabled:boolean){
 await AsyncStorage.setItem(preference,String(enabled));
 if(enabled)requestAutomaticEmailImport();
}

let busy=false;
export function tryEmailOperation():undefined|(()=>void){
 if(busy)return;
 busy=true;
 let released=false;
 return ()=>{if(!released){released=true;busy=false;}};
}
type Result={imported:number;processed:number;failed:number};
const listeners=new Set<(result:Result)=>void>();
export function subscribeEmailImportResults(listener:(result:Result)=>void){
 listeners.add(listener);
 return ()=>{listeners.delete(listener);};
}
export async function processPending(client:EmailImportClient,safe:()=>boolean,importPdf:(client:EmailImportClient,item:EmailImportItem)=>Promise<boolean>=importEmailPdf):Promise<Result>{
 const result={imported:0,processed:0,failed:0};
 if(!safe())return result;
 const inbox=await client.list();
 // Bounded, serial imports, and no new file started during a performance.
 for(const item of inbox.files.slice(0,10)){
  if(!safe())break;
  try{if(await importPdf(client,item))result.imported++;result.processed++;}
  catch{result.failed++;}
 }
 return result;
}
export async function runAutomaticEmailImports(safe:()=>boolean):Promise<"busy"|"done">{
 if(!ENABLE_INTERNAL_FEATURES||!endpoint||!safe())return "done";
 const release=tryEmailOperation();
 if(!release)return "busy";
 let result:Result|undefined;
 try{
  if(!await automaticEmailImportsEnabled()||!safe())return "done";
  const record=await loadMailbox(endpoint);
  if(!record||record.enrollment||!safe())return "done";
  const client=createEmailImportClient(endpoint,record.token);
  if(!(await client.mailbox()).verified||!safe())return "done";
  result=await processPending(client,safe);
 }catch{
  // No sensitive endpoint, token, or attachment information in diagnostics.
  result={imported:0,processed:0,failed:1};
 }finally{
  release();
  if(result&&(result.processed||result.failed))for(const listener of listeners)try{listener(result);}catch{}
 }
 return "done";
}
