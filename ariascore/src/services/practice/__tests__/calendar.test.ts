import { calendarDays, calendarDayLabel, calendarMonthLabel, groupByDay, monthOf, shiftMonth } from '../calendar';

describe('practice calendar', () => {
  test('starts on Monday and finishes on Sunday with adjacent-month dates', () => {
    const days=calendarDays('2026-12-01');
    expect(days[0]).toBe('2026-11-30');
    expect(days[days.length-1]).toBe('2027-01-03');
    expect(days).toHaveLength(35);
    expect(days.filter(d=>monthOf(d)==='2026-12-01')).toHaveLength(31);
  });
  test('supports a compact four-week February and a six-week month', () => {
    expect(calendarDays('2027-02-01')).toHaveLength(28);
    expect(calendarDays('2026-08-01')).toHaveLength(42);
  });
  test('includes leap day and navigates year boundaries without day overflow', () => {
    expect(calendarDays('2028-02-29')).toContain('2028-02-29');
    expect(shiftMonth('2026-12-31',1)).toBe('2027-01-01');
    expect(shiftMonth('2027-01-31',-1)).toBe('2026-12-01');
  });
  test('formats date-only labels with the device locale without shifting dates', () => {
    for (const day of ['2026-12-31','2027-01-01','2028-02-29','2026-03-08']) {
      const localNoon = new Date(day+'T12:00:00');
      expect(calendarDayLabel(day)).toBe(localNoon.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'}));
      expect(calendarMonthLabel(day)).toBe(localNoon.toLocaleDateString(undefined,{month:'long',year:'numeric'}));
    }
  });
  test('groups and sorts date buckets, preserving item order and ignoring missing dates', () => {
    const items=[{id:1,date:'2026-12-25'},{id:2,date:'2026-12-23'},{id:3,date:'2026-12-25'},{id:4,date:''}];
    const result=groupByDay(items,t=>t.date);
    expect([...result.keys()]).toEqual(['2026-12-23','2026-12-25']);
    expect(result.get('2026-12-25')?.map(t=>t.id)).toEqual([1,3]);
  });
});
