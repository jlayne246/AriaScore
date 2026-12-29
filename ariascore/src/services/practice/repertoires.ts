import { eventDeadline, type MusicEvent } from '../events/model';
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { initDB, openDatabase } from '../../../utils/database';
import { daysBetween } from './scheduler';
import { targetKey } from './target';
import type { Target } from './repository';
import type { Priority } from './types';
import { PRIORITY_RANK, legacyPriority, prioritySql } from './priority';

export type RepertoireKind = 'custom'|'linked'|'imported';
export interface Repertoire {
  id:string; name:string; kind:RepertoireKind; setlist_id:number|null;
  priority:Priority; deadline_on:string|null; planned_minutes:number; archived:0|1;
}
export const repertoireProjection = `id,name,kind,setlist_id,${prioritySql('priority_level')} AS priority,deadline_on,planned_minutes,archived`;
export interface RepertoireMember { repertoire_id:string; position:number; target_id:string; label:string|null }
export interface RepertoireData extends Repertoire { members:RepertoireMember[]; syncError?:string }
export interface PracticeSetlist { id:number; name:string; count:number }
interface Entry { music_id:number; start_page:number|null; end_page:number|null; page_count:number|null; entry_title:string|null }
async function db(){await initDB();return openDatabase();}
export async function listPracticeSetlists(){
  return (await db()).getAllAsync<PracticeSetlist>(`SELECT s.id,s.name,COUNT(ms.id) AS count FROM setlists s
    LEFT JOIN music_setlists ms ON ms.setlist_id=s.id GROUP BY s.id ORDER BY s.name COLLATE NOCASE`);
}
// Both ends of an excerpt must be known. An open end may use the library's
// verified page count; otherwise reject rather than silently practising a different range.
export function entryRange(e:Entry):[number|null,number|null] {
  if(e.start_page===null&&e.end_page===null)return [null,null];
  const a=e.start_page??1,b=e.end_page??e.page_count;
  if(!Number.isSafeInteger(a)||b===null||!Number.isSafeInteger(b)||a<1||b<a)
    throw new Error('A setlist excerpt needs a valid page range.');
  return [a,b];
}
async function materialise(tx:SQLiteDatabase,id:string,setlistId:number){
  const entries=await tx.getAllAsync<Entry>(`SELECT ms.music_id,ms.start_page,ms.end_page,ms.entry_title,mm.page_count
    FROM music_setlists ms JOIN music m ON m.id=ms.music_id LEFT JOIN music_metadata mm ON mm.id=m.id
    WHERE ms.setlist_id=? ORDER BY ms.position,ms.id`,setlistId);
  const members:RepertoireMember[]=[];
  const prior=await tx.getAllAsync<RepertoireMember>("SELECT * FROM practice_repertoire_members WHERE repertoire_id=? ORDER BY position",id);
  for(const e of entries){
    const [a,b]=entryRange(e),key=targetKey({musicId:e.music_id,segmentId:a===null?null:`pages:${a}-${b}`,partIds:null});
    // Never overwrite the existing target's phase, proficiency, history or archived state.
    let t=await tx.getFirstAsync<{id:string}>('SELECT id FROM practice_targets WHERE identity_key=?',key);
    if(!t){await tx.runAsync(`INSERT INTO practice_targets(id,music_id,identity_key,label,start_page,end_page,parts_json)
      VALUES(?,?,?,?,?,?,'null') ON CONFLICT(identity_key) DO NOTHING`,randomUUID(),e.music_id,key,a===null?'Whole score':`Pages ${a}–${b}`,a,b);
    t=await tx.getFirstAsync<{id:string}>('SELECT id FROM practice_targets WHERE identity_key=?',key);}
    if(!t)throw new Error('Practice target unavailable.');
    members.push({repertoire_id:id,position:members.length,target_id:t.id,label:e.entry_title?.trim()||null});
  }
  if(prior.length===members.length&&members.every((m,i)=>m.position===prior[i].position&&m.target_id===prior[i].target_id&&m.label===prior[i].label))return;
  await tx.runAsync('DELETE FROM practice_repertoire_members WHERE repertoire_id=?',id);
  for(const m of members)await tx.runAsync('INSERT INTO practice_repertoire_members VALUES(?,?,?,?)',m.repertoire_id,m.position,m.target_id,m.label);
}
/** Can participate in a larger transaction (e.g. saving an event and linking its programme). */
export async function createRepertoireInTransaction(tx:SQLiteDatabase,kind:RepertoireKind,name:string,setlistId:number|null=null){
  const id=randomUUID();
  if(kind!=='custom'){
    const source=await tx.getFirstAsync<{name:string}>('SELECT name FROM setlists WHERE id=?',setlistId);
    if(!source)throw new Error('Setlist unavailable.');
    name=name.trim()||source.name;
    if(kind==='linked'){
      const existing=await tx.getFirstAsync<{id:string}>("SELECT id FROM practice_repertoires WHERE kind='linked' AND setlist_id=?",setlistId);
      if(existing){await tx.runAsync('UPDATE practice_repertoires SET archived=0 WHERE id=?',existing.id);await materialise(tx,existing.id,setlistId!);return existing.id;}
    }
  }
  if(!name.trim())throw new Error('Enter a repertoire name.');
  await tx.runAsync('INSERT INTO practice_repertoires(id,name,kind,setlist_id) VALUES(?,?,?,?)',id,name.trim(),kind,kind==='linked'?setlistId:null);
  if(kind!=='custom')await materialise(tx,id,setlistId!);
  return id;
}
export async function createRepertoire(kind:RepertoireKind,name:string,setlistId:number|null=null){
  const conn=await db();let id='';
  await conn.withExclusiveTransactionAsync(async tx=>{id=await createRepertoireInTransaction(tx,kind,name,setlistId);});
  return id;
}
export async function listRepertoires(sync=false):Promise<RepertoireData[]>{
  const conn=await db();
  const errors=new Map<string,string>();
  if(sync){
    for(const r of await conn.getAllAsync<Repertoire>(`SELECT ${repertoireProjection} FROM practice_repertoires WHERE kind='linked' AND archived=0`)){
      try{await conn.withExclusiveTransactionAsync(async tx=>{
        const current=await tx.getFirstAsync<Repertoire>(`SELECT ${repertoireProjection} FROM practice_repertoires WHERE id=? AND kind='linked' AND archived=0`,r.id);
        if(!current)return;
        await materialise(tx,current.id,current.setlist_id!);
        await tx.runAsync('UPDATE practice_repertoires SET name=(SELECT name FROM setlists WHERE id=?) WHERE id=? AND name!=(SELECT name FROM setlists WHERE id=?)',current.setlist_id,current.id,current.setlist_id);
      });}catch(e){errors.set(r.id,e instanceof Error?e.message:'Setlist refresh failed.');}
    }
  }
  const rows=await conn.getAllAsync<Repertoire>(`SELECT ${repertoireProjection} FROM practice_repertoires ORDER BY name COLLATE NOCASE`);
  const members=await conn.getAllAsync<RepertoireMember>('SELECT * FROM practice_repertoire_members ORDER BY position');
  return rows.map(r=>({...r,members:members.filter(m=>m.repertoire_id===r.id),syncError:errors.get(r.id)}));
}
export async function saveRepertoire(id:string,fields:Pick<Repertoire,'name'|'priority'|'deadline_on'|'planned_minutes'|'archived'>){
  if(!fields.name.trim()||!Number.isSafeInteger(fields.planned_minutes)||fields.planned_minutes<1||fields.planned_minutes>1440)throw new Error('Enter a name and 1–1440 planned minutes.');
  if(fields.deadline_on!==null)daysBetween(fields.deadline_on,fields.deadline_on);
  await (await db()).runAsync(`UPDATE practice_repertoires SET name=CASE WHEN kind='linked' THEN name ELSE ? END,
    priority=?,priority_level=?,deadline_on=?,planned_minutes=?,archived=? WHERE id=?`,fields.name.trim(),legacyPriority(fields.priority),PRIORITY_RANK[fields.priority],fields.deadline_on,fields.planned_minutes,fields.archived,id);
}
export async function addMember(id:string,targetId:string){
  await (await db()).runAsync(`INSERT INTO practice_repertoire_members(repertoire_id,position,target_id)
    SELECT r.id,COALESCE((SELECT MAX(position)+1 FROM practice_repertoire_members WHERE repertoire_id=r.id),0),?
    FROM practice_repertoires r WHERE r.id=? AND r.kind!='linked' AND NOT EXISTS
      (SELECT 1 FROM practice_repertoire_members WHERE repertoire_id=r.id AND target_id=?)`,targetId,id,targetId);
}
export async function removeMember(id:string,position:number){
  await (await db()).runAsync(`DELETE FROM practice_repertoire_members WHERE repertoire_id=? AND position=?
    AND EXISTS(SELECT 1 FROM practice_repertoires WHERE id=? AND kind!='linked')`,id,position,id);
}

/** The earliest upcoming deadline and highest active priority affect planning only. */
export function contextualTarget(t:Target,repertoires:RepertoireData[],today:string,events:readonly MusicEvent[]=[]):Target{
  const contexts=repertoires.filter(r=>!r.archived&&r.members.some(m=>m.target_id===t.id));
  const deadlines=[t.deadline_on,...contexts.flatMap(r=>[r.deadline_on,eventDeadline(events,r.id,today)])].filter((d):d is string=>d!==null&&d>=today).sort();
  const priority=contexts.reduce((p,r)=>PRIORITY_RANK[r.priority]>PRIORITY_RANK[p]?r.priority:p,t.priority);
  return {...t,priority,deadline_on:deadlines[0]??t.deadline_on};
}

/** Distribute the repertoire's time budget across ordered activities.
 * Every activity needs at least one minute, even for an oversized programme.
 */
export function allocatedMinutes(total:number,count:number,index:number):string{
  return String(Math.max(1,Math.floor(total/Math.max(1,count))+(index<total%Math.max(1,count)?1:0)));
}
