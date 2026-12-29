import { daysBetween } from '../practice/scheduler';
export const EVENT_TYPES=['Service','Rehearsal','Concert','Recital','Exam','Other'] as const;
export type EventType=typeof EVENT_TYPES[number];
export interface MusicEvent {
  id:string; title:string; day:string; kind:EventType; location:string; notes:string;
  start_time?:string|null; end_time?:string|null;
  repertoire_id:string|null; status:'planned'|'completed'|'cancelled';
}
export function validateEvent(event:MusicEvent){
  if(!event||typeof event.id!=='string'||!event.id||typeof event.title!=='string'||!event.title.trim()||
    !EVENT_TYPES.includes(event.kind)||typeof event.location!=='string'||typeof event.notes!=='string'||
    !['planned','completed','cancelled'].includes(event.status)||
    !(event.repertoire_id===null||typeof event.repertoire_id==='string'&&!!event.repertoire_id))throw new Error('Enter a valid event title and details.');
  daysBetween(event.day,event.day);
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
