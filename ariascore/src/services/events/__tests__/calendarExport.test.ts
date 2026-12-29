import { buildEventCalendar } from '../calendarExport';
import { duplicateEventDraft, eventReminderLabel, reminderIsDue, prioritizeEventReminders, validateEvent, type MusicEvent } from '../model';

const event:MusicEvent={id:'event-1',title:'Sunday Eucharist',kind:'Service',day:'2027-01-03',location:'St Andrew’s',notes:'',repertoire_id:null,setlist_id:7,status:'planned',start_time:'09:00',end_time:'10:30',reminder_minutes:60};
const stamp=new Date('2026-12-29T10:15:00Z');
test('timed calendar exports contain stable UIDs, local times, reminders and escaped text',()=>{
  const result=buildEventCalendar([{...event,title:'Service, choir; organ',notes:'First line\nSecond line\\note'}],stamp);
  expect(result).toContain('DTSTAMP:20261229T101500Z\r\n');
  expect(result).toContain('UID:event-1@ariascore.layneinteractive.com\r\n');
  expect(result).toContain('DTSTART:20270103T090000\r\nDTEND:20270103T103000\r\n');
  expect(result).toContain('SUMMARY:Service\\, choir\\; organ\r\n');
  expect(result).toContain('DESCRIPTION:First line\\nSecond line\\\\note\r\n');
  expect(result).toContain('BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT60M\r\n');
  expect(result.endsWith('END:VCALENDAR\r\n')).toBe(true);
});
test('all-day, cancelled and completed events export without incorrect alarms',()=>{
  const result=buildEventCalendar([{...event,id:'a',start_time:null,end_time:null,status:'completed'},{...event,id:'b',status:'cancelled'}],stamp);
  expect(result).toContain('DTSTART;VALUE=DATE:20270103\r\nDTEND;VALUE=DATE:20270104\r\n');
  expect(result).toContain('STATUS:CANCELLED\r\n');
  expect(result).not.toContain('BEGIN:VALARM');
  expect(result.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(()=>buildEventCalendar([],stamp)).toThrow();
});
test('long Unicode lines are folded at 75 bytes and unfold to identical text',()=>{
  const title='🎵é'.repeat(45);
  const result=buildEventCalendar([{...event,title}],stamp);
  expect(result.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75)).toBe(true);
  expect(result.replace(/\r\n /g,'')).toContain('SUMMARY:'+title+'\r\n');
});
test('reminders respect time, all-day boundaries, and planned status',()=>{
  const at=(day:string,hour:string)=>new Date(day+'T'+hour+':00');
  expect(reminderIsDue(event,at('2027-01-03','07:59'))).toBe(false);
  expect(reminderIsDue(event,at('2027-01-03','08:00'))).toBe(true);
  expect(reminderIsDue(event,at('2027-01-03','10:29'))).toBe(true);
  expect(reminderIsDue(event,at('2027-01-03','10:30'))).toBe(false);
  expect(reminderIsDue({...event,status:'cancelled'},at('2027-01-03','08:30'))).toBe(false);
  const allDay={...event,start_time:null,end_time:null,reminder_minutes:1440};
  expect(reminderIsDue(allDay,at('2027-01-02','00:00'))).toBe(true);
  expect(reminderIsDue(allDay,at('2027-01-04','00:00'))).toBe(false);
  expect(prioritizeEventReminders([{...event,id:'earlier',reminder_minutes:null,day:'2027-01-02'},event],at('2027-01-03','08:30')).map(e=>e.id)).toEqual(['event-1','earlier']);
  expect(eventReminderLabel(10080)).toBe('1 week before');
  for(const bad of [-1,0,15.5,10081])expect(()=>validateEvent({...event,reminder_minutes:bad})).toThrow();
});
test('duplicate retains programme and reminder, resets occurrence identity and status',()=>{
  const original={...event,series_id:'series',status:'completed' as const};
  const duplicate=duplicateEventDraft(original,'2027-01-10');
  expect(duplicate).toMatchObject({title:event.title,day:'2027-01-10',setlist_id:7,repertoire_id:null,reminder_minutes:60,series_id:null,status:'planned'});
  expect(duplicate).not.toHaveProperty('id');
  expect(original.status).toBe('completed');
});
