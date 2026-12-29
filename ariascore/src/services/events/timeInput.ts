import { isEventTime } from './model';

export type TimeInput = { hour: string; minute: string; period: 'AM' | 'PM' };

/** UI uses 12-hour time; stored values remain canonical local 24-hour times. */
export function toTimeInput(time: string): TimeInput {
  const [hour, minute] = (isEventTime(time) ? time : '09:00').split(':').map(Number);
  return { hour: String(hour % 12 || 12), minute: String(minute).padStart(2, '0'), period: hour < 12 ? 'AM' : 'PM' };
}

export function fromTimeInput(input: TimeInput): string | null {
  if (!/^\d{1,2}$/.test(input.hour) || !/^\d{1,2}$/.test(input.minute)) return null;
  const hour = Number(input.hour), minute = Number(input.minute);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return String(hour % 12 + (input.period === 'PM' ? 12 : 0)).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
}

export function timeInputError(time: string | null, after?: string | null): string | null {
  if (!time) return 'Enter an hour from 1–12 and minutes from 00–59.';
  if (after && time <= after) return 'End time must be later than the start time.';
  return null;
}

function toMinutes(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}
function formatMinutes(total: number): string {
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

export function stepTimeInput(input: TimeInput, delta: number): TimeInput {
  const time = fromTimeInput(input);
  if (!time) return input;
  return toTimeInput(formatMinutes(((toMinutes(time) + delta) % 1440 + 1440) % 1440));
}

/** A new end time starts one hour later, without extending into another day. */
export function suggestedEndTime(start: string | null | undefined): string {
  return isEventTime(start) ? formatMinutes(Math.min(1439, toMinutes(start) + 60)) : '10:00';
}
