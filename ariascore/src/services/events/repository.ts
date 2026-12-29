import { randomUUID } from 'expo-crypto';
import { initDB, openDatabase } from '../../../utils/database';
import { createRepertoireInTransaction } from '../practice/repertoires';
import { validateEvent, type MusicEvent } from './model';
async function db(){await initDB();return openDatabase();}
export async function listEvents(){return (await db()).getAllAsync<MusicEvent>('SELECT * FROM music_events ORDER BY day,title COLLATE NOCASE');}
export async function saveEvent(fields:Omit<MusicEvent,'id'>,id=randomUUID(),linkSetlistId:number|null=null){
  const event={...fields,id,title:fields.title.trim()};validateEvent(event);
  if(linkSetlistId!==null&&event.repertoire_id!==null)throw new Error('Choose one programme.');
  const conn=await db();
  await conn.withExclusiveTransactionAsync(async tx=>{
    if(linkSetlistId!==null)event.repertoire_id=await createRepertoireInTransaction(tx,'linked','',linkSetlistId);
    if(event.repertoire_id&&!await tx.getFirstAsync('SELECT id FROM practice_repertoires WHERE id=?',event.repertoire_id))throw new Error('Repertoire unavailable.');
    await tx.runAsync('INSERT INTO music_events(id,title,day,kind,location,notes,repertoire_id,status) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,day=excluded.day,kind=excluded.kind,location=excluded.location,notes=excluded.notes,repertoire_id=excluded.repertoire_id,status=excluded.status',id,event.title,event.day,event.kind,event.location.trim(),event.notes.trim(),event.repertoire_id,event.status);
  });return id;
}
export async function deleteEvent(id:string){await (await db()).runAsync('DELETE FROM music_events WHERE id=?',id);}
