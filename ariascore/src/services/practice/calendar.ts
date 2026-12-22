import { addDays } from './scheduler';
import type { LocalDay } from './types';

/** Calendar months use YYYY-MM-01 local-day keys, never the device's UTC date. */
export const monthOf = (day: LocalDay): LocalDay => day.slice(0,7)+'-01';

export function shiftMonth(day: LocalDay, offset: number): LocalDay {
  const [year,month]=day.split('-').map(Number);
  const date=new Date(Date.UTC(year,month-1+offset,1));
  return date.toISOString().slice(0,10);
}

/** Monday-first calendar, padded to complete weeks using adjacent-month days. */
export function calendarDays(month: LocalDay): LocalDay[] {
  const first=monthOf(month);
  const weekday=new Date(first+'T00:00:00Z').getUTCDay();
  const start=addDays(first,-((weekday+6)%7));
  const end=shiftMonth(first,1);
  const result: LocalDay[]=[];
  for(let day=start;day<end||result.length%7!==0;day=addDays(day,1))result.push(day);
  return result;
}

export function groupByDay<T>(items:readonly T[], dayOf:(item:T)=>LocalDay): Map<LocalDay,T[]> {
  const grouped=new Map<LocalDay,T[]>();
  for(const item of items){
    const day=dayOf(item);
    if(!day)continue;
    const group=grouped.get(day);
    if(group)group.push(item);else grouped.set(day,[item]);
  }
  return new Map([...grouped].sort(([a],[b])=>a.localeCompare(b)));
}

// Local-day keys are date-only values. UTC formatting preserves that date even
// when the device changes time zone; reuse the formatters rather than asking
// Intl to construct one for every calendar cell on every interaction.
let dayFormatter: Intl.DateTimeFormat | undefined;
let monthFormatter: Intl.DateTimeFormat | undefined;
export function calendarDayLabel(day: LocalDay): string {
  dayFormatter ??= new Intl.DateTimeFormat(undefined,{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'});
  return dayFormatter.format(new Date(day+'T12:00:00Z'));
}
export function calendarMonthLabel(month: LocalDay): string {
  monthFormatter ??= new Intl.DateTimeFormat(undefined,{timeZone:'UTC',month:'long',year:'numeric'});
  return monthFormatter.format(new Date(month+'T12:00:00Z'));
}
