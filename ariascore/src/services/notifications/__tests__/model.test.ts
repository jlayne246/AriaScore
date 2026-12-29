import { defaultReminderPreferences,validateReminderPreferences,reminderPlan,reconcilePlan,reminderFingerprint,notificationRoute,EVENT_NOTIFICATION_LIMIT,REMINDER_PREFIX } from '../model';
import type { MusicEvent } from '../../events/model';
import { addDays } from '../../practice/scheduler';
const now=new Date('2027-01-01T10:00:00').getTime();
const event:MusicEvent={id:'event',title:'Sunday service',kind:'Service',day:'2027-01-03',location:'Church',notes:'',repertoire_id:null,status:'planned',start_time:'09:00',reminder_minutes:60};
const defaults=defaultReminderPreferences();
test('notifications are opt-in and practice days and time are validated',()=>{
  expect(reminderPlan([event],defaults,now)).toEqual([]);
  for(const override of [{practiceTime:'24:00'},{practiceDays:[]},{practiceDays:[1,1]},{practiceDays:[8]},{practiceTime:'09:7'}])expect(()=>validateReminderPreferences({...defaults,...override})).toThrow();
});
test('event notifications use the local start minus offset and exclude completed, cancelled and past reminders',()=>{
  const other=[event,{...event,id:'cancelled',status:'cancelled' as const},{...event,id:'completed',status:'completed' as const},{...event,id:'past',day:'2027-01-01',start_time:'09:00'},{...event,id:'none',reminder_minutes:null}];
  expect(reminderPlan(other,{...defaults,eventsEnabled:true},now)).toEqual([expect.objectContaining({id:REMINDER_PREFIX+'event.event',kind:'date',at:new Date('2027-01-03T08:00:00').getTime(),route:{kind:'event',eventId:'event',day:'2027-01-03'}})]);
});
test('all-day reminders, recurring series and device pending capacity are respected',()=>{
  const events=Array.from({length:104},(_,i)=>({...event,id:String(i),day:addDays('2027-01-03',i),start_time:null,reminder_minutes:1440}));
  const desired=reminderPlan(events,{...defaults,eventsEnabled:true,practiceEnabled:true,practiceDays:[2,3,4,5,6]},now);
  expect(desired.filter(r=>r.kind==='date')).toHaveLength(EVENT_NOTIFICATION_LIMIT);
  expect(desired.find(r=>r.kind==='date')).toMatchObject({at:new Date('2027-01-02T00:00:00').getTime()});
  expect(desired.filter(r=>r.kind==='weekly')).toHaveLength(5);
  expect(desired.length).toBeLessThan(64);
});
test('daily or selected weekday triggers use native repeating schedules',()=>{
  expect(reminderPlan([],{...defaults,practiceEnabled:true},now)).toEqual([expect.objectContaining({kind:'daily',hour:18,minute:0})]);
  expect(reminderPlan([],{...defaults,practiceEnabled:true,practiceTime:'07:15',practiceDays:[7,1]},now)).toEqual([expect.objectContaining({kind:'weekly',weekday:1,hour:7,minute:15}),expect.objectContaining({kind:'weekly',weekday:7,hour:7,minute:15})]);
});
test('reconcile preserves matching notifications and cancels only changed or removed AriaScore reminders',()=>{
  const desired=reminderPlan([event],{...defaults,eventsEnabled:true,practiceEnabled:true},now);
  const existing=desired.map(r=>({id:r.id,fingerprint:reminderFingerprint(r)}));
  const unrelated={id:'unrelated',fingerprint:'no'};
  expect(reconcilePlan([...existing,unrelated],desired)).toEqual({cancel:[],schedule:[]});
  const edited=reminderPlan([{...event,day:'2027-01-04'}],{...defaults,eventsEnabled:true},now);
  expect(reconcilePlan([...existing,unrelated],edited)).toEqual({cancel:existing.map(r=>r.id),schedule:edited});
  expect(reconcilePlan([...existing,unrelated],[])).toEqual({cancel:existing.map(r=>r.id),schedule:[]});
});
test('notification responses accept only owned documented routes',()=>{
  expect(notificationRoute({marker:'ariascore-local-reminder',kind:'event',day:'2027-01-03',eventId:'event'})).toEqual({kind:'event',day:'2027-01-03',eventId:'event'});
  expect(notificationRoute({marker:'ariascore-local-reminder',kind:'practice'})).toEqual({kind:'practice'});
  expect(notificationRoute({marker:'ariascore-local-reminder',kind:'event',day:'2027-02-30',eventId:'event'})).toBeNull();
  expect(notificationRoute({kind:'event',day:event.day,eventId:event.id})).toBeNull();
});
