import { eventTimeLabel, validateEvent, upcomingMusicEvents, eventDeadline, occurrenceDays, canChangeFollowing, type MusicEvent } from '../model';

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

test('recurrence uses local calendar dates across year and DST boundaries',()=>{
  expect(occurrenceDays('2026-12-27',{frequency:'Weekly',count:3})).toEqual(['2026-12-27','2027-01-03','2027-01-10']);
  expect(occurrenceDays('2027-03-07',{frequency:'Fortnightly',count:3})).toEqual(['2027-03-07','2027-03-21','2027-04-04']);
  expect(occurrenceDays('2028-02-28',{frequency:'Daily',count:3})).toEqual(['2028-02-28','2028-02-29','2028-03-01']);
});
test('monthly repeats retain original anchor after shorter months',()=>{
  expect(occurrenceDays('2028-01-31',{frequency:'Monthly',count:4})).toEqual(['2028-01-31','2028-02-29','2028-03-31','2028-04-30']);
  expect(occurrenceDays('2027-01-31',{frequency:'Monthly',count:3})).toEqual(['2027-01-31','2027-02-28','2027-03-31']);
});
test('invalid recurrence and series are rejected; only planned current/future occurrences can bulk edit',()=>{
  for(const count of [0,1,105,2.5,NaN])expect(()=>occurrenceDays(event.day,{frequency:'Weekly',count})).toThrow();
  expect(()=>occurrenceDays('2027-02-30',{frequency:'Weekly',count:2})).toThrow();
  expect(()=>validateEvent({...event,series_id:''})).toThrow();
  expect(canChangeFollowing(event,event.day)).toBe(false);
  expect(canChangeFollowing({...event,series_id:'series'},event.day)).toBe(true);
  expect(canChangeFollowing({...event,series_id:'series',status:'completed'},event.day)).toBe(false);
  expect(canChangeFollowing({...event,series_id:'series'},'2027-01-04')).toBe(false);
});
