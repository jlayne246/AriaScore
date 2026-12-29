import { addDays, daysBetween } from '../practice/scheduler';
export const EVENT_TYPES=['Service','Rehearsal','Concert','Recital','Exam','Other'] as const;
export type EventType=typeof EVENT_TYPES[number];
export interface MusicEvent {
  id:string; title:string; day:string; kind:EventType; location:string; notes:string;
  start_time?:string|null; end_time?:string|null; series_id?:string|null;
  repertoire_id:string|null; setlist_id?:number|null; status:'planned'|'completed'|'cancelled';
}
export function validateEvent(event:MusicEvent){
  if(!event||typeof event.id!=='string'||!event.id||typeof event.title!=='string'||!event.title.trim()||
    !EVENT_TYPES.includes(event.kind)||typeof event.location!=='string'||typeof event.notes!=='string'||
    !['planned','completed','cancelled'].includes(event.status)||
    !(event.repertoire_id===null||typeof event.repertoire_id==='string'&&!!event.repertoire_id))throw new Error('Enter a valid event title and details.');
  daysBetween(event.day,event.day);
  if(event.setlist_id!=null&&(!Number.isSafeInteger(event.setlist_id)||event.setlist_id<1))throw new Error('Invalid event setlist.');
  if(event.series_id!=null&&(typeof event.series_id!=='string'||!event.series_id.trim()))throw new Error('Invalid event series.');
  if((event.start_time!=null && !isEventTime(event.start_time)) || (event.end_time!=null && !isEventTime(event.end_time)))
    throw new Error('Enter times in 24-hour HH:mm format.');
  if(event.end_time!=null && (!event.start_time || event.end_time<=event.start_time))
    throw new Error('End time must be later than the start time on the same date.');
}
export function isEventTime(value:unknown):value is string {
  return typeof value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
export function eventTimeLabel(event:Pick<MusicEvent,'start_time'|'end_time'>):string|null {
  if(!isEventTime(event.start_time))return null;
  const format=(value:string)=>{const [hour,minute]=value.split(':').map(Number);return (hour%12||12)+':'+String(minute).padStart(2,'0')+(hour<12?' am':' pm');};
  return format(event.start_time)+(isEventTime(event.end_time)?' – '+format(event.end_time):'');
}
export function compareEvents(a:MusicEvent,b:MusicEvent):number {
  return a.day.localeCompare(b.day) || (a.start_time??'').localeCompare(b.start_time??'') || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
}
/** Only future/ongoing planned events influence review planning, never retention. */
export function eventDeadline(events:readonly MusicEvent[], repertoireId:string,today:string):string|null{
  return events.filter(e=>e.repertoire_id===repertoireId&&e.status==='planned'&&e.day>=today).map(e=>e.day).sort()[0]??null;
}

/** Planned events still relevant to the musician, in chronological order. */
export function upcomingMusicEvents(events: readonly MusicEvent[], today: string): MusicEvent[] {
  return events.filter(e => e.status === 'planned' && e.day >= today)
    .sort(compareEvents);
}


export const REPEAT_FREQUENCIES=['Daily','Weekly','Fortnightly','Monthly'] as const;
export type RepeatFrequency=typeof REPEAT_FREQUENCIES[number];
export type EventRepeat={frequency:RepeatFrequency;count:number};
export const MAX_EVENT_OCCURRENCES=104;
/** Monthly repeats stick to the original day-of-month, clamped only for shorter months. */
export function occurrenceDays(day:string,repeat:EventRepeat):string[]{
  daysBetween(day,day);
  if(!REPEAT_FREQUENCIES.includes(repeat.frequency)||!Number.isInteger(repeat.count)||repeat.count<2||repeat.count>MAX_EVENT_OCCURRENCES)
    throw new Error('Choose between 2 and 104 occurrences.');
  const anchor=new Date(day+'T00:00:00Z');
  return Array.from({length:repeat.count},(_,i)=>{
    if(repeat.frequency!=='Monthly'){const result=addDays(day,i*({Daily:1,Weekly:7,Fortnightly:14}[repeat.frequency]));daysBetween(result,result);return result;}
    const date=new Date(anchor);date.setUTCDate(1);date.setUTCMonth(anchor.getUTCMonth()+i);
    const last=new Date(date);last.setUTCMonth(last.getUTCMonth()+1,0);
    date.setUTCDate(Math.min(anchor.getUTCDate(),last.getUTCDate()));
    const result=date.toISOString().slice(0,10);daysBetween(result,result);return result;
  });
}
export function canChangeFollowing(event:MusicEvent,today:string):boolean{
  return !!event.series_id&&event.status==='planned'&&event.day>=today;
}
