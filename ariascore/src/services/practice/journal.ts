import { addDays, daysBetween } from './scheduler';
import type { Session } from './repository';

export const ACTIVITY_TYPES = ['Technique','Warm-up','Scales','Sight-reading','Ear training','Theory','Improvisation','Other'] as const;
export type ActivityType = typeof ACTIVITY_TYPES[number];
export interface ActivityLog {
  id: string; day: string; category: ActivityType; title: string; active_seconds: number; notes: string;
}
export type JournalEntry = Pick<Session,'id'|'score_title'|'target_label'|'active_seconds'|'completed_at'|'outcome'|'achieved_tempo'|'notes'> & {day:string; kind:'score'|'activity'};
export function validateActivity(a:ActivityLog) {
  if(!a || typeof a.id!=='string'||!a.id||typeof a.title!=='string'||!a.title.trim()||!ACTIVITY_TYPES.includes(a.category)||
    !Number.isSafeInteger(a.active_seconds)||a.active_seconds<1||a.active_seconds>86400||typeof a.notes!=='string') throw new Error('Enter an activity and a duration from 1 second to 24 hours.');
  daysBetween(a.day,a.day);
}
export function journalEntries(sessions:readonly Session[], activities:readonly ActivityLog[], localDay:(date:Date)=>string):JournalEntry[] {
  return [...sessions.filter(s=>s.status==='completed'&&s.completed_at).map(s=>({...s,day:localDay(new Date(s.completed_at!)),kind:'score' as const})),
    ...activities.map(a=>({id:a.id,day:a.day,kind:'activity' as const,score_title:a.title,target_label:a.category,active_seconds:a.active_seconds,completed_at:null,outcome:null,achieved_tempo:null,notes:a.notes}))]
    .sort((a,b)=>b.day.localeCompare(a.day)||(b.completed_at??'').localeCompare(a.completed_at??''));
}
export function practiceSummary(entries:readonly JournalEntry[], from:string, to:string) {
  const items=entries.filter(e=>e.day>=from&&e.day<=to&&e.active_seconds>0);
  return {seconds:items.reduce((n,e)=>n+e.active_seconds,0), days:new Set(items.map(e=>e.day)).size, scoreSessions:items.filter(e=>e.kind==='score').length, activities:items.filter(e=>e.kind==='activity').length};
}
export function practiceStreaks(entries:readonly JournalEntry[],today:string) {
  const days=[...new Set(entries.filter(e=>e.day<=today&&e.active_seconds>0).map(e=>e.day))].sort();
  let longest=0,run=0,previous:string|null=null;
  for(const day of days){run=previous&&daysBetween(previous,day)===1?run+1:1;longest=Math.max(longest,run);previous=day;}
  return {current:previous===today||previous===addDays(today,-1)?run:0,longest};
}
