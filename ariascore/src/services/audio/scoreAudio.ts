import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FS from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import {getDatabase} from "../../../utils/database";
export type ScoreAudio={id:string;name:string;file:string;kind:"import"|"recording";created:number};
const prefix="ariascore.scoreAudio.v1.";
export const AUDIO_SETTING_KEY="ariascore.scoreAudio.v1";
const directory=()=>{if(!FS.documentDirectory)throw new Error("Local storage unavailable.");return FS.documentDirectory+"score-audio/";};
export function audioUri(item:ScoreAudio){return directory()+item.file;}
export function validateAudioItems(raw:unknown):ScoreAudio[]{
 if(!Array.isArray(raw))throw new Error("Invalid audio collection.");
 const ids=new Set<string>(),files=new Set<string>();
 return raw.map(item=>{
  if(!item||typeof item.id!=="string"||!/^[a-z0-9-]+$/i.test(item.id)||typeof item.file!=="string"||!/^[a-z0-9-]+\.[a-z0-9]{1,8}$/i.test(item.file)||typeof item.name!=="string"||!item.name.trim()||!["import","recording"].includes(item.kind)||!Number.isFinite(item.created)||ids.has(item.id)||files.has(item.file))throw new Error("Invalid or duplicate audio record.");
  ids.add(item.id);files.add(item.file);return {id:item.id,name:item.name,file:item.file,kind:item.kind,created:item.created};
 });
}
let migration:Promise<void>|null=null;
export function migrateLegacyScoreAudio(){
 if(!migration)migration=(async()=>{
  const db=await getDatabase();
  const keys=(await AsyncStorage.getAllKeys()).filter(k=>k.startsWith(prefix)&&/^\d+$/.test(k.slice(prefix.length)));
  for(const k of keys){
   const score=Number(k.slice(prefix.length));
   const raw=await AsyncStorage.getItem(k);
   if(raw&&await db.getFirstAsync("SELECT id FROM music WHERE id = ?",score)){
    const items=validateAudioItems(JSON.parse(raw));
    await db.runAsync("INSERT INTO music_settings (music_id,key,value) VALUES (?,?,?) ON CONFLICT(music_id,key) DO NOTHING",score,AUDIO_SETTING_KEY,JSON.stringify(items));
   }
   await AsyncStorage.removeItem(k);
  }
 })().catch(e=>{migration=null;throw e;});
 return migration;
}
export async function readScoreAudio(score:number):Promise<ScoreAudio[]>{
 await migrateLegacyScoreAudio();
 const db=await getDatabase();
 const row=await db.getFirstAsync<{value:string}>("SELECT value FROM music_settings WHERE music_id=? AND key=?",score,AUDIO_SETTING_KEY);
 return row?.value?validateAudioItems(JSON.parse(row.value)):[];
}
let queue:Promise<unknown>=Promise.resolve();
function mutate(score:number,fn:(items:ScoreAudio[])=>ScoreAudio[]){const next=queue.then(async()=>{
 const items=fn(await readScoreAudio(score));const db=await getDatabase();
 await db.runAsync("INSERT INTO music_settings (music_id,key,value) VALUES (?,?,?) ON CONFLICT(music_id,key) DO UPDATE SET value=excluded.value",score,AUDIO_SETTING_KEY,JSON.stringify(items));return items;
 });queue=next.catch(()=>{});return next;}
export async function allocateAudio(name:string,kind:ScoreAudio["kind"]):Promise<ScoreAudio>{
 const dir=directory();if(!(await FS.getInfoAsync(dir)).exists)await FS.makeDirectoryAsync(dir,{intermediates:true});
 const id=Crypto.randomUUID();const extension=kind==="recording"?"m4a":(name.match(/\.([a-zA-Z0-9]{1,8})$/)?.[1]??"audio").toLowerCase();
 return {id,name,file:id+"."+extension,kind,created:Date.now()};
}
export async function importScoreAudio(score:number,name:string,uri:string){const item=await allocateAudio(name,"import");await FS.copyAsync({from:uri,to:audioUri(item)});try{return await mutate(score,x=>[item,...x]);}catch(e){await FS.deleteAsync(audioUri(item),{idempotent:true});throw e;}}
export async function saveRecording(score:number,item:ScoreAudio){const info=await FS.getInfoAsync(audioUri(item));if(!info.exists||!info.size)throw new Error("Recording was not saved.");return mutate(score,x=>x.some(a=>a.id===item.id)?x:[item,...x]);}
export async function removeScoreAudio(score:number,item:ScoreAudio){const items=await mutate(score,x=>x.filter(a=>a.id!==item.id));await FS.deleteAsync(audioUri(item),{idempotent:true});return items;}
export async function renameScoreAudio(score:number,id:string,name:string){return mutate(score,x=>x.map(a=>a.id===id?{...a,name}:a));}
