import type { MusicEvent } from '../events/model';

export interface ReminderPreferences {
  eventsEnabled:boolean;
  practiceEnabled:boolean;
  practiceTime:string;
  practiceDays:number[];
}
export const defaultReminderPreferences=():ReminderPreferences=>({eventsEnabled:false,practiceEnabled:false,practiceTime:'18:00',practiceDays:[1,2,3,4,5,6,7]});
export const REMINDER_PREFIX='ariascore.reminder.';
export const EVENT_CHANNEL='ariascore-events';
export const PRACTICE_CHANNEL='ariascore-practice';
// Leave headroom beneath iOS's 64 pending notifications, including weekly practice reminders.
export const EVENT_NOTIFICATION_LIMIT=56;
export function validateReminderPreferences(value:ReminderPreferences){
  if(typeof value.eventsEnabled!=='boolean'||typeof value.practiceEnabled!=='boolean'||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.practiceTime)||
    !Array.isArray(value.practiceDays)||!value.practiceDays.length||new Set(value.practiceDays).size!==value.practiceDays.length||
    value.practiceDays.some(d=>!Number.isInteger(d)||d<1||d>7))throw new Error('Choose a valid practice reminder time and at least one day.');
}
export type ReminderRoute={kind:'event';eventId:string;day:string}|{kind:'practice'};
type ReminderBase={id:string;title:string;body:string;channelId:string;route:ReminderRoute};
export type DesiredReminder=ReminderBase&({kind:'date';at:number}|{kind:'daily';hour:number;minute:number;zone:string}|{kind:'weekly';weekday:number;hour:number;minute:number;zone:string});
export function reminderPlan(events:readonly MusicEvent[],preferences:ReminderPreferences,now:number):DesiredReminder[]{
  validateReminderPreferences(preferences);
  const desired:DesiredReminder[]=[];
  if(preferences.practiceEnabled){
    const [hour,minute]=preferences.practiceTime.split(':').map(Number);
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone+':'+new Date(now).getTimezoneOffset();
    const base={title:'Time to practise',body:'Open Practice to review your plan and due targets.',channelId:PRACTICE_CHANNEL,route:{kind:'practice'} as const};
    if(preferences.practiceDays.length===7)desired.push({...base,id:REMINDER_PREFIX+'practice.daily',kind:'daily',hour,minute,zone});
    else for(const weekday of [...preferences.practiceDays].sort((a,b)=>a-b))desired.push({...base,id:REMINDER_PREFIX+'practice.'+weekday,kind:'weekly',weekday,hour,minute,zone});
  }
  if(preferences.eventsEnabled){
    const upcoming=events.filter(e=>e.status==='planned'&&e.reminder_minutes!=null).map(e=>({
      event:e,at:new Date(e.day+'T'+(e.start_time??'00:00')+':00').getTime()-e.reminder_minutes!*60000,
    })).filter(e=>Number.isFinite(e.at)&&e.at>now).sort((a,b)=>a.at-b.at||a.event.id.localeCompare(b.event.id)).slice(0,EVENT_NOTIFICATION_LIMIT);
    for(const {event,at} of upcoming){
      const body=[event.kind,event.day,event.start_time??'All day',event.location].filter(Boolean).join(' · ');
      desired.push({id:REMINDER_PREFIX+'event.'+event.id,kind:'date',at,title:event.title,body,channelId:EVENT_CHANNEL,route:{kind:'event',day:event.day,eventId:event.id}});
    }
  }
  return desired;
}
// Include the exact desired schedule and contents; changing an event replaces only its own pending notice.
export const reminderFingerprint=(r:DesiredReminder)=>JSON.stringify(['v1',r]);
export type ExistingReminder={id:string;fingerprint?:unknown};
export function reconcilePlan(existing:readonly ExistingReminder[],desired:readonly DesiredReminder[]){
  const map=new Map(desired.map(r=>[r.id,r]));
  const owned=existing.filter(r=>r.id.startsWith(REMINDER_PREFIX));
  const retained=new Set(owned.filter(r=>{const target=map.get(r.id);return target&&r.fingerprint===reminderFingerprint(target);}).map(r=>r.id));
  return {cancel:owned.filter(r=>!retained.has(r.id)).map(r=>r.id),schedule:desired.filter(r=>!retained.has(r.id))};
}
export function notificationRoute(data:unknown):ReminderRoute|null{
  if(!data||typeof data!=='object')return null;
  const value=data as Partial<ReminderRoute>&{marker?:unknown};
  if(value.marker!=='ariascore-local-reminder')return null;
  if(value.kind==='practice')return {kind:'practice'};
  if(value.kind==='event'&&typeof value.eventId==='string'&&value.eventId&&typeof value.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.day)){
    const date=new Date(value.day+'T00:00:00Z');
    if(Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value.day)return {kind:'event',eventId:value.eventId,day:value.day};
  }
  return null;
}
