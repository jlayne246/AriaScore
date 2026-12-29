import { randomUUID } from 'expo-crypto';
import { invalidateReminders } from '../notifications/invalidation';
import { initDB, openDatabase } from '../../../utils/database';
import { createRepertoireInTransaction } from '../practice/repertoires';
import { canChangeFollowing, occurrenceDays, validateEvent, type EventRepeat, type MusicEvent } from './model';
async function db(){await initDB();return openDatabase();}
export async function listEvents(){return (await db()).getAllAsync<MusicEvent>('SELECT * FROM music_events ORDER BY day,start_time,title COLLATE NOCASE,id');}
type SaveOptions={repeat?:EventRepeat;followingFrom?:string};
export async function saveEvent(fields:Omit<MusicEvent,'id'>,id=randomUUID(),linkSetlistId:number|null=null,options:SaveOptions={}){
  const event={...fields,id,title:fields.title.trim(),start_time:fields.start_time??null,end_time:fields.end_time??null,series_id:fields.series_id??null,setlist_id:fields.setlist_id??null,reminder_minutes:fields.reminder_minutes??null};validateEvent(event);
  if(linkSetlistId!==null&&(event.repertoire_id!==null||(event.setlist_id!==null&&event.setlist_id!==linkSetlistId)))throw new Error('Choose one programme.');
  const days=options.repeat?occurrenceDays(event.day,options.repeat):[event.day];
  const conn=await db();
  await conn.withExclusiveTransactionAsync(async tx=>{
    const old=await tx.getFirstAsync<MusicEvent>('SELECT * FROM music_events WHERE id=?',id);
    if(options.repeat&&(old||event.status!=='planned'||options.followingFrom))throw new Error('Repeats can only be created for a new planned event.');
    if(options.followingFrom&&(!old||!canChangeFollowing(old,options.followingFrom)||event.day!==old.day||event.status!==old.status))
      throw new Error('Only details of upcoming planned occurrences can be changed together. Edit a single event to change its date or status.');
    event.series_id=options.repeat?randomUUID():old?.series_id??null;
    if(linkSetlistId!==null){event.repertoire_id=await createRepertoireInTransaction(tx,'linked','',linkSetlistId);event.setlist_id=linkSetlistId;}
    if(event.repertoire_id){
      const repertoire=await tx.getFirstAsync<{kind:string;setlist_id:number|null}>('SELECT kind,setlist_id FROM practice_repertoires WHERE id=?',event.repertoire_id);
      if(!repertoire)throw new Error('Repertoire unavailable.');
      if(repertoire.kind==='linked'){
        if(event.setlist_id!==null&&event.setlist_id!==repertoire.setlist_id)throw new Error('The practice repertoire belongs to a different setlist.');
        event.setlist_id=repertoire.setlist_id;
      }else if(event.setlist_id!==null)throw new Error('Choose one programme.');
    }
    if(event.setlist_id!==null&&!await tx.getFirstAsync('SELECT id FROM setlists WHERE id=?',event.setlist_id))throw new Error('Setlist unavailable.');
    if(options.followingFrom&&old){
      await tx.runAsync('UPDATE music_events SET title=?,kind=?,location=?,notes=?,repertoire_id=?,setlist_id=?,start_time=?,end_time=?,reminder_minutes=? WHERE series_id=? AND day>=? AND status=?',event.title,event.kind,event.location.trim(),event.notes.trim(),event.repertoire_id,event.setlist_id,event.start_time,event.end_time,event.reminder_minutes,old.series_id!,old.day,'planned');
    }else{
      for(const [i,day] of days.entries()){
        await tx.runAsync('INSERT INTO music_events(id,title,day,kind,location,notes,repertoire_id,status,start_time,end_time,series_id,setlist_id,reminder_minutes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,day=excluded.day,kind=excluded.kind,location=excluded.location,notes=excluded.notes,repertoire_id=excluded.repertoire_id,status=excluded.status,start_time=excluded.start_time,end_time=excluded.end_time,series_id=excluded.series_id,setlist_id=excluded.setlist_id,reminder_minutes=excluded.reminder_minutes',i===0?id:randomUUID(),event.title,day,event.kind,event.location.trim(),event.notes.trim(),event.repertoire_id,event.status,event.start_time,event.end_time,event.series_id,event.setlist_id,event.reminder_minutes);
      }
    }
  });await invalidateReminders();return id;
}
export async function deleteEvent(id:string,followingFrom?:string){
  const conn=await db();
  if(!followingFrom){await conn.runAsync('DELETE FROM music_events WHERE id=?',id);await invalidateReminders();return;}
  await conn.withExclusiveTransactionAsync(async tx=>{
    const old=await tx.getFirstAsync<MusicEvent>('SELECT * FROM music_events WHERE id=?',id);
    if(!old||!canChangeFollowing(old,followingFrom))throw new Error('Only upcoming planned occurrences can be deleted together.');
    await tx.runAsync('DELETE FROM music_events WHERE series_id=? AND day>=? AND status=?',old.series_id!,old.day,'planned');
  });await invalidateReminders();
}
