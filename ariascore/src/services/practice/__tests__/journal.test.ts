import { journalEntries, practiceStreaks, practiceSummary, validateActivity, type ActivityLog } from '../journal';
import type { Session } from '../repository';
import { eventDeadline, validateEvent, type MusicEvent } from '../../events/model';

const activity=(id:string,day:string):ActivityLog=>({id,day,category:'Technique',title:'Scales',active_seconds:120,notes:''});
const event=(id:string,day:string,status:MusicEvent['status']='planned',repertoire_id:string|null='r'):MusicEvent=>({id,day,title:'Recital',kind:'Recital',location:'',notes:'',repertoire_id,status});
const session:Session={id:'s',target_id:'t',score_title:'Piece',target_label:'Whole score',started_at:'2026-12-25T23:50:00Z',completed_at:'2026-12-26T00:05:00Z',status:'completed',active_seconds:300,outcome:'good',achieved_tempo:80,notes:'',review_before_json:null,review_after_json:null};

test('journal counts independent activities and completed score reviews exactly once',()=>{
  const entries=journalEntries([session,{...session,id:'cancelled',status:'cancelled'}],[activity('a','2026-12-25'),activity('b','2026-12-26')],()=> '2026-12-25');
  expect(practiceSummary(entries,'2026-12-25','2026-12-26')).toEqual({seconds:540,days:2,scoreSessions:1,activities:2});
  expect(entries.find(e=>e.kind==='activity')).toMatchObject({outcome:null,completed_at:null});
  expect(practiceStreaks(entries,'2026-12-27')).toEqual({current:2,longest:2});
  expect(practiceStreaks(entries,'2026-12-28')).toEqual({current:0,longest:2});
});
test('validation rejects invalid dates and durations',()=>{
  expect(()=>validateActivity(activity('a','2026-02-30'))).toThrow();
  expect(()=>validateActivity({...activity('a','2026-12-25'),active_seconds:0})).toThrow();
  expect(()=>validateEvent(event('e','2026-02-30'))).toThrow();
});
test('event deadline selects earliest planned event in its own repertoire',()=>{
  const events=[event('1','2026-12-24'),event('2','2026-12-28','cancelled'),event('3','2026-12-28','completed'),event('4','2026-12-28','planned','other'),event('5','2027-01-03'),event('6','2026-12-31')];
  expect(eventDeadline(events,'r','2026-12-28')).toBe('2026-12-31');
  expect(eventDeadline(events,'r','2027-01-04')).toBeNull();
});
