import { validateRoutine, type PracticeRoutine, type RoutineItem } from './routines';
import { validateActivity, type ActivityLog } from './journal';
import { validateEvent, type MusicEvent } from '../events/model';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Target, Session } from './repository';
import { targetColumns,targetProjection } from './repository';
import { repertoireProjection } from './repertoires';
import { PRIORITIES, PRIORITY_RANK, legacyPriority } from './priority';
import { daysBetween } from './scheduler';
import { targetKey } from './target';
import type { Repertoire, RepertoireMember } from './repertoires';

type StoredTarget = Omit<Target,'title'|'uri'|'composer'>;
export interface PracticeBackup { version: 1; targets: StoredTarget[]; sessions: Session[]; repertoires?: Repertoire[]; members?: RepertoireMember[]; activities?: ActivityLog[]; events?: MusicEvent[]; routines?: PracticeRoutine[] }
const sessionColumns = ['id','target_id','score_title','target_label','started_at','completed_at','active_seconds','status','outcome','achieved_tempo','notes','review_before_json','review_after_json'] as const;

export async function snapshotPractice(db: SQLiteDatabase): Promise<PracticeBackup> {
  const targets=await db.getAllAsync<StoredTarget>(`SELECT ${targetProjection()} FROM practice_targets`);
  const sessions=await db.getAllAsync<Session>('SELECT * FROM practice_sessions');
  const repertoires=await db.getAllAsync<Repertoire>(`SELECT ${repertoireProjection} FROM practice_repertoires`);
  const members=await db.getAllAsync<RepertoireMember>('SELECT * FROM practice_repertoire_members');
  const activities=await db.getAllAsync<ActivityLog>('SELECT * FROM practice_activity_logs');
  const events=await db.getAllAsync<MusicEvent>('SELECT * FROM music_events');
  const routineRows=await db.getAllAsync<{id:string;name:string}>('SELECT id,name FROM practice_routines');
  const routineItems=await db.getAllAsync<RoutineItem&{routine_id:string}>('SELECT routine_id,target_id,minutes,entry_label FROM practice_routine_items ORDER BY position');
  const routines=routineRows.map(r=>({...r,items:routineItems.filter(i=>i.routine_id===r.id).map(({routine_id,...i})=>i)}));
  return {version:1,targets,repertoires,members,activities,events,routines,sessions:sessions.map(s=>s.status==='running'?{...s,status:'paused'}:s)};
}
const bad=()=>{throw new Error('Invalid practice backup data.');};
const isText=(v:unknown)=>typeof v==='string'&&v.length>0;
const integer=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const optionalInteger=(v:unknown,min:number,max?:number)=>v===null||integer(v,min,max);
function validDay(v:string|null){if(v!==null)daysBetween(v,v);}
export function validatePracticeBackup(value:PracticeBackup|undefined,musicIds:Set<number>,setlistIds?:Set<number>) {
  if(value===undefined)return;
  if(!value||value.version!==1||!Array.isArray(value.targets)||!Array.isArray(value.sessions))bad();
  const ids=new Set<string>(), keys=new Set<string>(), sessions=new Set<string>();
  for(const t of value.targets){
    if(!t||!isText(t.id)||ids.has(t.id)||!musicIds.has(t.music_id)||!isText(t.label)||!isText(t.identity_key)||keys.has(t.identity_key)||
      !['exploration','acquisition','consolidation','refinement','performance-ready','maintenance'].includes(t.phase)||
      !PRIORITIES.includes(t.priority)||!optionalInteger(t.difficulty,1,5)||!optionalInteger(t.proficiency,1,5)||
      !optionalInteger(t.target_tempo,20,400)||!optionalInteger(t.retention_interval_days,1,365)||![0,1].includes(t.archived)||
      !(t.algorithm_version===null||t.algorithm_version==='practice-heuristic-v1'||t.algorithm_version==='practice-custom-v1')||
      !((t.start_page===null&&t.end_page===null)||(integer(t.start_page,1)&&integer(t.end_page,t.start_page!))))bad();
    const parts=JSON.parse(t.parts_json);
    if(parts!==null&&(!Array.isArray(parts)||parts.some(p=>typeof p!=='string')))bad();
    if(targetKey({musicId:t.music_id,segmentId:t.start_page===null?null:`pages:${t.start_page}-${t.end_page}`,partIds:parts})!==t.identity_key)bad();
    [t.deadline_on,t.override_on,t.retention_due_on,t.last_reviewed_on].forEach(validDay);
    ids.add(t.id);keys.add(t.identity_key);
  }
  if(value.repertoires!==undefined||value.members!==undefined){
    if(!Array.isArray(value.repertoires)||!Array.isArray(value.members))bad();
    const collections=new Set<string>(),linked=new Set<number>(),positions=new Set<string>();
    for(const r of value.repertoires!){
      if(!r||!isText(r.id)||collections.has(r.id)||!isText(r.name)||!r.name.trim()||
        !['custom','linked','imported'].includes(r.kind)||!PRIORITIES.includes(r.priority)||
        !integer(r.planned_minutes,1,1440)||![0,1].includes(r.archived)||
        (r.kind==='linked'?(!integer(r.setlist_id,1)||linked.has(r.setlist_id!)||(setlistIds!==undefined&&!setlistIds.has(r.setlist_id!))):r.setlist_id!==null))bad();
      validDay(r.deadline_on);collections.add(r.id);if(r.setlist_id!==null)linked.add(r.setlist_id);
    }
    for(const m of value.members!){
      if(!m||!collections.has(m.repertoire_id)||!ids.has(m.target_id)||!integer(m.position,0)||!(m.label===null||typeof m.label==='string'))bad();
      const key=JSON.stringify([m.repertoire_id,m.position]);if(positions.has(key))bad();positions.add(key);
    }
  }
  const activityIds=new Set<string>(),eventIds=new Set<string>(),collectionIds=new Set((value.repertoires??[]).map(r=>r.id));
  if(value.activities!==undefined){
    if(!Array.isArray(value.activities))bad();
    for(const a of value.activities){validateActivity(a);if(activityIds.has(a.id))bad();activityIds.add(a.id);}
  }
  if(value.events!==undefined){
    if(!Array.isArray(value.events))bad();
    for(const e of value.events){validateEvent(e);if(eventIds.has(e.id)||e.repertoire_id!==null&&!collectionIds.has(e.repertoire_id)||e.setlist_id!=null&&setlistIds!==undefined&&!setlistIds.has(e.setlist_id))bad();
      const repertoire=value.repertoires?.find(r=>r.id===e.repertoire_id);
      if(e.setlist_id!=null&&repertoire&&(repertoire.kind!=='linked'||repertoire.setlist_id!==e.setlist_id))bad();eventIds.add(e.id);}
  }
  if(value.routines!==undefined){
    if(!Array.isArray(value.routines))bad();
    const routineIds=new Set<string>();
    for(const r of value.routines){validateRoutine(r,ids);if(routineIds.has(r.id))bad();routineIds.add(r.id);}
  }
  let pending=0;
  for(const s of value.sessions){
    if(!s||!isText(s.id)||sessions.has(s.id)||!(s.target_id===null||ids.has(s.target_id))||
      !isText(s.score_title)||!isText(s.target_label)||!isText(s.started_at)||!Number.isFinite(Date.parse(s.started_at))||
      !integer(s.active_seconds,0)||!['paused','running','review','completed','cancelled'].includes(s.status)||
      !(s.outcome===null||['again','hard','good','easy'].includes(s.outcome))||!optionalInteger(s.achieved_tempo,20,400)||
      typeof s.notes!=='string'||(s.completed_at!==null&&(!isText(s.completed_at)||!Number.isFinite(Date.parse(s.completed_at))))||
      (s.status==='completed'&&(s.outcome===null||s.completed_at===null))||
      [s.review_before_json,s.review_after_json].some(v=>v!==null&&typeof v!=='string'))bad();
    if(['paused','running','review'].includes(s.status)){if(!s.target_id||++pending>1)bad();}
    sessions.add(s.id);
  }
}
export async function restorePractice(db:SQLiteDatabase,data:PracticeBackup|undefined,restoredMusicIds:Set<number>){
  if(!data)return;
  const kept=new Set<string>();
  for(const t of data.targets){
    if(!restoredMusicIds.has(t.music_id))continue;
    await db.runAsync(`INSERT INTO practice_targets(${targetColumns.join(',')},priority_level) VALUES(${targetColumns.map(()=>'?').join(',')},?)`,...targetColumns.map(c=>c==='priority'?legacyPriority(t.priority):t[c]),PRIORITY_RANK[t.priority]);
    kept.add(t.id);
  }
  for(const original of data.sessions){
    const s={...original};
    if(s.target_id!==null&&!kept.has(s.target_id)){
      s.target_id=null;if(['paused','running','review'].includes(s.status))s.status='cancelled';
    }
    if(s.status==='running')s.status='paused';
    await db.runAsync(`INSERT INTO practice_sessions(${sessionColumns.join(',')}) VALUES(${sessionColumns.map(()=>'?').join(',')})`,...sessionColumns.map(c=>s[c]));
  }
  for(const r of data.repertoires??[]){
    await db.runAsync('INSERT INTO practice_repertoires(id,name,kind,setlist_id,priority,priority_level,deadline_on,planned_minutes,archived) VALUES(?,?,?,?,?,?,?,?,?)',
      r.id,r.name,r.kind,r.setlist_id,legacyPriority(r.priority),PRIORITY_RANK[r.priority],r.deadline_on,r.planned_minutes,r.archived);
  }
  for(const r of data.routines??[]){
    await db.runAsync('INSERT INTO practice_routines(id,name) VALUES(?,?)',r.id,r.name);
    for(const [position,i] of r.items.entries())if(kept.has(i.target_id))await db.runAsync('INSERT INTO practice_routine_items(routine_id,position,target_id,minutes,entry_label) VALUES(?,?,?,?,?)',r.id,position,i.target_id,i.minutes,i.entry_label);
  }
  for(const a of data.activities??[])await db.runAsync('INSERT INTO practice_activity_logs(id,day,category,title,active_seconds,notes) VALUES(?,?,?,?,?,?)',a.id,a.day,a.category,a.title,a.active_seconds,a.notes);
  for(const e of data.events??[])await db.runAsync('INSERT INTO music_events(id,title,day,kind,location,notes,repertoire_id,status,start_time,end_time,series_id,setlist_id,reminder_minutes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',e.id,e.title,e.day,e.kind,e.location,e.notes,e.repertoire_id,e.status,e.start_time??null,e.end_time??null,e.series_id??null,e.setlist_id??(data.repertoires??[]).find(r=>r.id===e.repertoire_id&&r.kind==='linked')?.setlist_id??null,e.reminder_minutes??null);
  for(const m of data.members??[])if(kept.has(m.target_id))
    await db.runAsync('INSERT INTO practice_repertoire_members VALUES(?,?,?,?)',m.repertoire_id,m.position,m.target_id,m.label);

}
