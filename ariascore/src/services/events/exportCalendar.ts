import * as FS from 'expo-file-system/legacy';
import { randomUUID } from 'expo-crypto';
import { exportDocumentFile } from '../export/scoreExport';
import { buildEventCalendar } from './calendarExport';
import type { MusicEvent } from './model';

export async function exportCalendar(events:readonly MusicEvent[],destination:'save'|'share'){
  if(!FS.cacheDirectory)throw new Error('Export cache unavailable.');
  const uri=FS.cacheDirectory+'events-'+randomUUID()+'.ics';
  const filename=events.length===1?'AriaScore-'+events[0].day+'.ics':'AriaScore-Events.ics';
  try{
    await FS.writeAsStringAsync(uri,buildEventCalendar(events));
    return await exportDocumentFile(uri,filename,'ics',destination);
  }finally{await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});}
}
