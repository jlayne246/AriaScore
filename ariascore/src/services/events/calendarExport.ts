import { addDays } from '../practice/scheduler';
import { validateEvent, type MusicEvent } from './model';

const text=(value:string)=>value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const date=(day:string)=>day.replace(/-/g,'');
const time=(day:string,clock:string)=>date(day)+'T'+clock.replace(':','')+'00';
const stamp=(value:Date)=>value.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
const bytes=(char:string)=>{const n=char.codePointAt(0)!;return n<0x80?1:n<0x800?2:n<0x10000?3:4;};
/** RFC 5545: fold long content lines at 75 UTF-8 octets, never split a character. */
function fold(line:string):string{
  let result='',length=0;
  for(const ch of line){
    const n=bytes(ch);
    if(length+n>75){result+='\r\n ';length=1;}
    result+=ch;length+=n;
  }
  return result;
}
/** Export concrete occurrences (rather than RRULEs) to preserve moved and cancelled exceptions. */
export function buildEventCalendar(events:readonly MusicEvent[],now=new Date()):string{
  if(!events.length)throw new Error('No events to export.');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Layne Interactive//AriaScore Events//EN','CALSCALE:GREGORIAN'];
  for(const event of events){
    validateEvent(event);
    lines.push('BEGIN:VEVENT','UID:'+encodeURIComponent(event.id)+'@ariascore.layneinteractive.com','DTSTAMP:'+stamp(now),'SUMMARY:'+text(event.title));
    if(event.start_time){
      // Floating local times: calendar clients interpret them in their own local timezone.
      lines.push('DTSTART:'+time(event.day,event.start_time));
      if(event.end_time)lines.push('DTEND:'+time(event.day,event.end_time));
    }else{
      lines.push('DTSTART;VALUE=DATE:'+date(event.day),'DTEND;VALUE=DATE:'+date(addDays(event.day,1)));
    }
    lines.push('CATEGORIES:'+text(event.kind),'STATUS:'+(event.status==='cancelled'?'CANCELLED':'CONFIRMED'));
    if(event.location)lines.push('LOCATION:'+text(event.location));
    if(event.notes)lines.push('DESCRIPTION:'+text(event.notes));
    if(event.status==='planned'&&event.reminder_minutes!=null)
      lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+event.reminder_minutes+'M','DESCRIPTION:'+text(event.title),'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n')+'\r\n';
}
