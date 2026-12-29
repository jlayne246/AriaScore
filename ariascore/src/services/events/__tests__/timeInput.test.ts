import { fromTimeInput, toTimeInput, stepTimeInput, suggestedEndTime, timeInputError } from '../timeInput';

describe('event time input', () => {
  test.each([
    ['00:00', '12', '00', 'AM'],
    ['00:05', '12', '05', 'AM'],
    ['09:30', '9', '30', 'AM'],
    ['12:00', '12', '00', 'PM'],
    ['18:07', '6', '07', 'PM'],
    ['23:59', '11', '59', 'PM'],
  ] as const)('round-trips %s through the 12-hour editor', (stored, hour, minute, period) => {
    const draft = { hour, minute, period };
    expect(toTimeInput(stored)).toEqual(draft);
    expect(fromTimeInput(draft)).toBe(stored);
  });
  test.each([
    ['', '00'], ['0', '00'], ['13', '00'], ['09', '60'], ['9', ''], ['x', '00'], ['9', '-1'],
  ])('rejects incomplete or invalid time (%s:%s)', (hour, minute) => {
    expect(fromTimeInput({ hour, minute, period: 'AM' })).toBeNull();
  });
  test('accepts single-digit input and stores a padded minute', () => {
    expect(fromTimeInput({hour:'6',minute:'7',period:'PM'})).toBe('18:07');
  });
  test.each([
    ['11:55', 5, '12:00'],
    ['23:55', 5, '00:00'],
    ['00:00', -5, '23:55'],
    ['12:30', -60, '11:30'],
    ['18:07', 5, '18:12'],
  ] as const)('steps %s by %s minutes to %s', (before, delta, after) => {
    expect(fromTimeInput(stepTimeInput(toTimeInput(before), delta))).toBe(after);
  });
  test('invalid end times remain unconfirmable without discarding the draft', () => {
    expect(timeInputError(null, '18:00')).not.toBeNull();
    expect(timeInputError('17:59', '18:00')).not.toBeNull();
    expect(timeInputError('18:00', '18:00')).not.toBeNull();
    expect(timeInputError('00:15', '23:30')).not.toBeNull();
    expect(timeInputError('18:01', '18:00')).toBeNull();
    expect(timeInputError('00:00')).toBeNull();
  });
  test('end time suggestion is based on start and stays on the same day', () => {
    expect(suggestedEndTime('18:00')).toBe('19:00');
    expect(suggestedEndTime('23:30')).toBe('23:59');
    expect(suggestedEndTime('23:59')).toBe('23:59');
  });
});
