import { eventTimeLabel, validateEvent, upcomingMusicEvents, eventDeadline, type MusicEvent } from '../model';

const event: MusicEvent = {id:'e',title:'Sunday Eucharist',day:'2027-01-03',kind:'Service',location:'',notes:'',repertoire_id:'r',status:'planned'};
test('legacy date-only events stay valid and optional times format for local display',()=>{
  expect(()=>validateEvent(event)).not.toThrow();
  expect(eventTimeLabel(event)).toBeNull();
  expect(eventTimeLabel({...event,start_time:'09:00',end_time:'10:30'})).toBe('9:00 am – 10:30 am');
  expect(eventTimeLabel({...event,start_time:'12:00'})).toBe('12:00 pm');
  expect(eventTimeLabel({...event,start_time:'00:00'})).toBe('12:00 am');
});
test('reject malformed times, missing start and same-day end before start',()=>{
  for(const fields of [{start_time:'9:00'},{start_time:'24:00'},{start_time:'11:60'},{end_time:'12:00'},{start_time:'12:00',end_time:'10:00'},{start_time:'12:00',end_time:'12:00'}]){
    expect(()=>validateEvent({...event,...fields})).toThrow();
  }
  expect(()=>validateEvent({...event,start_time:'09:00',end_time:'10:30'})).not.toThrow();
});
test('upcoming events sort by day and time but practice deadlines remain date-only',()=>{
  const events=[{...event,id:'evening',title:'A',start_time:'18:00'},{...event,id:'morning',title:'Z',start_time:'09:00'}, {...event,id:'later',day:'2027-01-04',start_time:'08:00'}];
  expect(upcomingMusicEvents(events,'2026-12-28').map(e=>e.id)).toEqual(['morning','evening','later']);
  expect(eventDeadline(events,'r','2026-12-28')).toBe('2027-01-03');
});
