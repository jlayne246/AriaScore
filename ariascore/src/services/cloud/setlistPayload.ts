import type { SQLiteDatabase } from "expo-sqlite";
import type { JsonValue } from "./types";
import { canonicalJson } from "./revisionCodec";
export interface PortableFolder {id:string;name:string;parentId:string|null}
export interface PortableEntry {id:string;scoreId:string;position:number;title:string|null;notes:string|null;start:number|null;end:number|null;sectionName?:string}
export interface SetlistPayload {name:string;description:string|null;notes:string|null;folders:PortableFolder[];memberships:string[];entries:PortableEntry[]}
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid setlist record");return v as Record<string,unknown>;}
function id(v:unknown):string{if(typeof v!=="string"||! /^[A-Za-z0-9_-]{1,128}$/.test(v))throw Error("Invalid setlist identity");return v;}
function text(v:unknown,required=false):string|null{if(v===null&&!required)return null;if(typeof v!=="string"||v.length>20000||(required&&!v.trim()))throw Error("Invalid setlist text");return v;}
function integer(v:unknown,nullable=false):number|null{if(v===null&&nullable)return null;if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0)throw Error("Invalid setlist position or page");return v;}
export function decodeSetlist(value:unknown):SetlistPayload{
  const v=record(value);
  if(!Array.isArray(v.folders)||!Array.isArray(v.memberships)||!Array.isArray(v.entries)||v.folders.length>2000||v.entries.length>10000||v.memberships.length>2000)throw Error("Invalid setlist collection");
  const folders=v.folders.map(f=>{const x=record(f);return {id:id(x.id),name:text(x.name,true)!,parentId:x.parentId===null?null:id(x.parentId)};});
  const seen=new Set<string>();
  const ordered:PortableFolder[]=[];
  const pending=new Map(folders.map(f=>[f.id,f]));
  if(pending.size!==folders.length)throw Error("Duplicate folder identity");
  while(pending.size){
    const size=pending.size;
    for(const [key,f] of pending)if(f.parentId===null||seen.has(f.parentId)){ordered.push(f);seen.add(key);pending.delete(key);}
    if(size===pending.size)throw Error("Missing parent or cyclic folder hierarchy");
  }
  const memberships=v.memberships.map(id).sort();
  if(new Set(memberships).size!==memberships.length||memberships.some(x=>!seen.has(x)))throw Error("Invalid folder memberships");
  const entries=v.entries.map(e=>{const x=record(e);const start=integer(x.start,true),end=integer(x.end,true);
    if((start!==null&&start<1)||(end!==null&&end<1)||(start!==null&&end!==null&&end<start))throw Error("Invalid entry page range");
    const sectionName=x.sectionName==null?null:text(x.sectionName,true);
    if(sectionName && sectionName.length>100)throw Error("Invalid section name");
    return {...(sectionName?{sectionName}:{}),id:id(x.id),scoreId:id(x.scoreId),position:integer(x.position)!,title:text(x.title),notes:text(x.notes),start,end};});
  if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error("Duplicate entry identity");
  // Preserve the sender's entry order even when positions are tied. Never sort by
  // a device-local row ID after importing.
  return {name:text(v.name,true)!,description:text(v.description),notes:text(v.notes),folders:ordered,memberships,entries};
}
export function setlistWireValue(p:SetlistPayload):JsonValue{return JSON.parse(JSON.stringify(p)) as JsonValue;}
export function sameSetlist(a:SetlistPayload,b:SetlistPayload):boolean{
  const canonical=(p:SetlistPayload)=>({...p,folders:[...p.folders].sort((a,b)=>a.id.localeCompare(b.id))});
  return canonicalJson(canonical(a))===canonicalJson(canonical(b));
}
export interface LocalSetlist {id:number;cloudId:string;name:string}
export async function readLocalSetlist(db:SQLiteDatabase,localId:number):Promise<SetlistPayload>{
  const s=await db.getFirstAsync<{name:string;description:string|null;notes:string|null}>("SELECT name,description,notes FROM setlists WHERE id=?",localId);
  if(!s)throw Error("Local setlist unavailable");
  const entries=await db.getAllAsync<PortableEntry>(`SELECT e.cloud_id AS id,m.cloud_id AS scoreId,e.position,e.entry_title AS title,e.notes,e.start_page AS start,e.end_page AS end,e.section_name AS sectionName
    FROM music_setlists e JOIN music m ON m.id=e.music_id WHERE e.setlist_id=? ORDER BY e.position,e.id`,localId);
  const memberships=(await db.getAllAsync<{id:string}>(`SELECT f.cloud_id AS id FROM setlist_folder_memberships sf JOIN setlist_folders f ON f.id=sf.folder_id WHERE sf.setlist_id=?`,localId)).map(x=>x.id);
  const all=await db.getAllAsync<PortableFolder>(`SELECT f.cloud_id AS id,f.name,p.cloud_id AS parentId FROM setlist_folders f LEFT JOIN setlist_folders p ON f.parent_id=p.id`);
  const byId=new Map(all.map(f=>[f.id,f]));
  const used=new Map<string,PortableFolder>();
  for(const member of memberships){
    let key:string|null=member;
    const path=new Set<string>();
    while(key!==null){
      if(path.has(key))throw Error("Cyclic local folder hierarchy");
      path.add(key);const f=byId.get(key);if(!f)throw Error("Missing local folder");used.set(key,f);key=f.parentId;
    }
  }
  return decodeSetlist({...s,entries,folders:[...used.values()],memberships});
}

/** Additive import only. Call in an exclusive transaction. Existing folders
 * must match by stable identity and hierarchy; no silent name-based merges. */
export async function importNewSetlist(db:SQLiteDatabase,cloudId:string,payload:SetlistPayload):Promise<number>{
  const p=decodeSetlist(payload);
  const existing=await db.getFirstAsync<{id:number}>("SELECT id FROM setlists WHERE cloud_id=?",cloudId);
  if(existing)throw Error("Setlist already exists; no overwrite performed");
  const scores=new Map<string,number>();
  for(const e of p.entries){
    if(scores.has(e.scoreId))continue;
    const row=await db.getFirstAsync<{id:number}>("SELECT id FROM music WHERE cloud_id=?",e.scoreId);
    if(!row)throw Error("Download every score in this setlist before importing it.");
    scores.set(e.scoreId,row.id);
  }
  const folders=new Map<string,number>();
  for(const f of p.folders){
    const parent=f.parentId===null?null:folders.get(f.parentId);
    if(parent===undefined)throw Error("Folder parent unavailable");
    const row=await db.getFirstAsync<{id:number;name:string;parent_id:number|null}>("SELECT id,name,parent_id FROM setlist_folders WHERE cloud_id=?",f.id);
    if(row){if(row.name!==f.name||row.parent_id!==parent)throw Error("Existing folder has competing changes");folders.set(f.id,row.id);}
    else{
      const r=await db.runAsync("INSERT INTO setlist_folders(name,parent_id,cloud_id) VALUES (?,?,?)",f.name,parent,f.id);
      folders.set(f.id,r.lastInsertRowId);
    }
  }
  const s=await db.runAsync("INSERT INTO setlists(name,description,notes,cloud_id) VALUES (?,?,?,?)",p.name,p.description,p.notes,cloudId);
  for(const f of p.memberships)await db.runAsync("INSERT INTO setlist_folder_memberships(folder_id,setlist_id) VALUES (?,?)",folders.get(f)!,s.lastInsertRowId);
  // Input order determines row insertion order for ties, matching the sender.
  for(const e of p.entries)await db.runAsync(`INSERT INTO music_setlists(music_id,setlist_id,position,entry_title,notes,start_page,end_page,cloud_id,section_name) VALUES (?,?,?,?,?,?,?,?,?)`,
    scores.get(e.scoreId)!,s.lastInsertRowId,e.position,e.title,e.notes,e.start,e.end,e.id,e.sectionName??null);
  return s.lastInsertRowId;
}
