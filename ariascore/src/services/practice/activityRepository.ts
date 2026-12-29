import { randomUUID } from 'expo-crypto';
import { initDB, openDatabase } from '../../../utils/database';
import { localToday } from './repository';
import { validateActivity, type ActivityLog } from './journal';
async function db(){await initDB();return openDatabase();}
export async function listActivities(){return (await db()).getAllAsync<ActivityLog>('SELECT * FROM practice_activity_logs ORDER BY day DESC');}
export async function saveActivity(fields:Omit<ActivityLog,'id'>,id=randomUUID()){
  const activity={...fields,id,title:fields.title.trim()};validateActivity(activity);
  if(activity.day>localToday())throw new Error('Practice can only be logged for today or an earlier date.');
  await (await db()).runAsync('INSERT INTO practice_activity_logs(id,day,category,title,active_seconds,notes) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET day=excluded.day,category=excluded.category,title=excluded.title,active_seconds=excluded.active_seconds,notes=excluded.notes',id,activity.day,activity.category,activity.title,activity.active_seconds,activity.notes.trim());
}
export async function deleteActivity(id:string){await (await db()).runAsync('DELETE FROM practice_activity_logs WHERE id=?',id);}
