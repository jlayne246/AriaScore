import { daysBetween } from '../practice/scheduler';
export const EVENT_TYPES=['Service','Rehearsal','Concert','Recital','Exam','Other'] as const;
export type EventType=typeof EVENT_TYPES[number];
export interface MusicEvent {
  id:string; title:string; day:string; kind:EventType; location:string; notes:string;
  repertoire_id:string|null; status:'planned'|'completed'|'cancelled';
}
export function validateEvent(event:MusicEvent){
  if(!event||typeof event.id!=='string'||!event.id||typeof event.title!=='string'||!event.title.trim()||
    !EVENT_TYPES.includes(event.kind)||typeof event.location!=='string'||typeof event.notes!=='string'||
    !['planned','completed','cancelled'].includes(event.status)||
    !(event.repertoire_id===null||typeof event.repertoire_id==='string'&&!!event.repertoire_id))throw new Error('Enter a valid event title and details.');
  daysBetween(event.day,event.day);
}
/** Only future/ongoing planned events influence review planning, never retention. */
export function eventDeadline(events:readonly MusicEvent[], repertoireId:string,today:string):string|null{
  return events.filter(e=>e.repertoire_id===repertoireId&&e.status==='planned'&&e.day>=today).map(e=>e.day).sort()[0]??null;
}

/** Planned events still relevant to the musician, in chronological order. */
export function upcomingMusicEvents(events: readonly MusicEvent[], today: string): MusicEvent[] {
  return events.filter(e => e.status === 'planned' && e.day >= today)
    .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
