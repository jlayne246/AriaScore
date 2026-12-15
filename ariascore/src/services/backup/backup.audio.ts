import * as FS from "expo-file-system/legacy";
import {randomUUID} from "expo-crypto";
import {AUDIO_SETTING_KEY,audioUri,validateAudioItems,type ScoreAudio} from "../audio/scoreAudio";
import type {AriaScoreLibraryBackup,BackupMusicSetting} from "./backup.types";
import {ensureDirectory,joinUri} from "./backup.files";
import {BackupError} from "./backup.errors";

export function validatePortableAudio(raw:unknown,musicIds:Set<number>){
 if(raw===undefined)return [];
 if(!Array.isArray(raw))throw new BackupError("Invalid associated audio collection.");
 const scores=new Set<number>(),files=new Set<string>();
 return raw.map(row=>{
  if(!row||!musicIds.has(row.musicId)||scores.has(row.musicId))throw new BackupError("Invalid associated audio score.");
  scores.add(row.musicId);
  const items=validateAudioItems(row.items);
  for(const item of items){if(files.has(item.file))throw new BackupError("Duplicate audio filename.");files.add(item.file);}
  return {musicId:row.musicId,items};
 });
}
async function verifiedCopy(from:string,to:string){
 const source=await FS.getInfoAsync(from);
 if(!source.exists||source.isDirectory||!source.size)throw new BackupError("An associated audio file is missing or empty.");
 await FS.copyAsync({from,to});
 const target=await FS.getInfoAsync(to);
 if(!target.exists||target.isDirectory||target.size!==source.size)throw new BackupError("Associated audio copy verification failed.");
}
export async function exportScoreAudio(settings:BackupMusicSetting[],ids:Set<number>,work:string){
 const records=validatePortableAudio(settings.filter(s=>s.key===AUDIO_SETTING_KEY).map(s=>({musicId:s.musicId,items:JSON.parse(s.value??"[]")})),ids);
 if(records.some(r=>r.items.length)){const dir=joinUri(work,"audio");await ensureDirectory(dir);
  for(const row of records)for(const item of row.items)await verifiedCopy(audioUri(item),joinUri(dir,item.file));
 }
 return records;
}
export async function stageScoreAudio(library:AriaScoreLibraryBackup,work:string,staged:string[]){
 if(library.musicSettings.some(s=>s.key===AUDIO_SETTING_KEY))throw new BackupError("Audio metadata must use the portable audio collection.");
 const rows=validatePortableAudio(library.scoreAudio,new Set(library.scores.map(s=>s.id)));
 for(const row of rows){
  const items:ScoreAudio[]=[];
  for(const original of row.items){
   const item={...original,file:randomUUID()+"."+original.file.split(".").pop()};
   const dest=audioUri(item);
   if(!FS.documentDirectory)throw new BackupError("Local storage unavailable.");
   await ensureDirectory(FS.documentDirectory+"score-audio/");
   staged.push(dest);await verifiedCopy(joinUri(joinUri(work,"audio"),original.file),dest);items.push(item);
  }
  library.musicSettings.push({musicId:row.musicId,key:AUDIO_SETTING_KEY,value:JSON.stringify(items)});
 }
}
