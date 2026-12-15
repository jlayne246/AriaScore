import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FS from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
export type ScoreAudio={id:string;name:string;file:string;kind:"import"|"recording";created:number};
const key=(score:number)=>"ariascore.scoreAudio.v1."+score;
const directory=()=>{if(!FS.documentDirectory)throw new Error("Local storage unavailable.");return FS.documentDirectory+"score-audio/";};
export function audioUri(item:ScoreAudio){return directory()+item.file;}
export async function readScoreAudio(score:number):Promise<ScoreAudio[]>{
 const raw=await AsyncStorage.getItem(key(score));if(!raw)return [];
 const items=JSON.parse(raw);return Array.isArray(items)?items:[];
}
let queue:Promise<unknown>=Promise.resolve();
function mutate(score:number,fn:(items:ScoreAudio[])=>ScoreAudio[]){const next=queue.then(async()=>{const items=fn(await readScoreAudio(score));await AsyncStorage.setItem(key(score),JSON.stringify(items));return items;});queue=next.catch(()=>{});return next;}
export async function allocateAudio(name:string,kind:ScoreAudio["kind"]):Promise<ScoreAudio>{
 const dir=directory();await FS.makeDirectoryAsync(dir,{intermediates:true});
 const id=Crypto.randomUUID();const extension=kind==="recording"?"m4a":(name.match(/\.([a-zA-Z0-9]{1,8})$/)?.[1]??"audio").toLowerCase();
 return {id,name,file:id+"."+extension,kind,created:Date.now()};
}
export async function importScoreAudio(score:number,name:string,uri:string){const item=await allocateAudio(name,"import");await FS.copyAsync({from:uri,to:audioUri(item)});try{return await mutate(score,x=>[item,...x]);}catch(e){await FS.deleteAsync(audioUri(item),{idempotent:true});throw e;}}
export async function saveRecording(score:number,item:ScoreAudio){const info=await FS.getInfoAsync(audioUri(item));if(!info.exists||!info.size)throw new Error("Recording was not saved.");return mutate(score,x=>x.some(a=>a.id===item.id)?x:[item,...x]);}
export async function removeScoreAudio(score:number,item:ScoreAudio){const items=await mutate(score,x=>x.filter(a=>a.id!==item.id));await FS.deleteAsync(audioUri(item),{idempotent:true});return items;}
export async function renameScoreAudio(score:number,id:string,name:string){return mutate(score,x=>x.map(a=>a.id===id?{...a,name}:a));}
