import { randomUUID } from 'expo-crypto';
import { initDB, openDatabase } from '../../../utils/database';
export interface RoutineItem { target_id:string; minutes:number; entry_label:string|null }
export interface PracticeRoutine { id:string; name:string; items:RoutineItem[] }
export function validateRoutine(r:PracticeRoutine,targetIds?:Set<string>){
  if(!r||typeof r.id!=='string'||!r.id||typeof r.name!=='string'||!r.name.trim()||!Array.isArray(r.items)||
    r.items.some(i=>!i||typeof i.target_id!=='string'||!i.target_id||(targetIds&&!targetIds.has(i.target_id))||!Number.isInteger(i.minutes)||i.minutes<1||i.minutes>1440||!(i.entry_label===null||typeof i.entry_label==='string')))throw new Error('A routine requires a name and valid target durations.');
}
export async function listRoutines():Promise<PracticeRoutine[]>{
  await initDB();const db=await openDatabase();
  const rows=await db.getAllAsync<{id:string;name:string}>('SELECT id,name FROM practice_routines ORDER BY name COLLATE NOCASE');
  const items=await db.getAllAsync<RoutineItem&{routine_id:string}>('SELECT routine_id,target_id,minutes,entry_label FROM practice_routine_items ORDER BY position');
  return rows.map(r=>({...r,items:items.filter(i=>i.routine_id===r.id).map(({routine_id,...i})=>i)}));
}
export async function createRoutine(name:string,items:RoutineItem[]){
  const r={id:randomUUID(),name:name.trim(),items};validateRoutine(r);
  if(!items.length)throw new Error('Add at least one practice target.');
  await initDB();const db=await openDatabase();
  await db.withExclusiveTransactionAsync(async tx=>{
    await tx.runAsync('INSERT INTO practice_routines(id,name) VALUES(?,?)',r.id,r.name);
    for(const [position,i] of items.entries()){
      if(!await tx.getFirstAsync('SELECT id FROM practice_targets WHERE id=? AND archived=0',i.target_id))throw new Error('A practice target is no longer available.');
      await tx.runAsync('INSERT INTO practice_routine_items(routine_id,position,target_id,minutes,entry_label) VALUES(?,?,?,?,?)',r.id,position,i.target_id,i.minutes,i.entry_label);
    }
  });
  return r.id;
}
export async function deleteRoutine(id:string){
  await initDB();const db=await openDatabase();
  await db.runAsync('DELETE FROM practice_routines WHERE id=?',id);
}
/** A run is a fresh snapshot, not a copy of previous completion state. */
export function routinePlan(r:PracticeRoutine,day:string,activeIds:Set<string>){
  return {day,mode:r.name,items:r.items.filter(i=>activeIds.has(i.target_id)).map(i=>({targetId:i.target_id,minutes:String(i.minutes),entryLabel:i.entry_label??undefined}))};
}
