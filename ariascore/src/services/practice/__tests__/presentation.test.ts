import { PHASE_DESCRIPTIONS, practiceTime, practiceTimeRemaining, profileScheduleLabel } from '../presentation';

describe('practice presentation', () => {
  test.each([
    [0, '0 min', '0m'],
    [1, '1 sec', '1s'],
    [25, '25 sec', '25s'],
    [59, '59 sec', '59s'],
    [60, '1 min', '1m'],
    [121, '2 min', '2m'],
    [3660, '1h 1m', '1h 1m'],
  ] as const)('formats %i seconds', (seconds, normal, compact) => {
    expect(practiceTime(seconds)).toBe(normal);
    expect(practiceTime(seconds, true)).toBe(compact);
  });
  test('remaining time stays accurate during the final minute', () => {
    expect(practiceTimeRemaining(30, 25)).toBe('30 min');
    expect(practiceTimeRemaining(30, 1775)).toBe('25 sec');
    expect(practiceTimeRemaining(30, 1800)).toBe('0 min');
    expect(practiceTimeRemaining(30, 1810)).toBe('0 min');
  });
  test('unreviewed targets show their first practice status without a fake interval', () => {
    expect(profileScheduleLabel(null, null, 'Wed, 23 Dec 2026', true)).toBe('First practice pending');
    expect(profileScheduleLabel(null, null, 'Wed, 23 Dec 2026', false)).toBe('First practice pending · Next review: Wed, 23 Dec 2026');
  });
  test('reviewed targets retain the due date and interval', () => {
    expect(profileScheduleLabel('2026-12-21', 2, 'Wed, 23 Dec 2026', false)).toBe('Next review: Wed, 23 Dec 2026 · 2 day interval');
    expect(profileScheduleLabel('2026-12-21', 1, 'Tue, 22 Dec 2026', true)).toBe('Due now · 1 day interval');
    expect(profileScheduleLabel('2026-12-21', null, 'Tue, 22 Dec 2026', true)).toBe('Due now');
  });
  test('all six learning phases have guidance', () => {
    expect(Object.keys(PHASE_DESCRIPTIONS)).toHaveLength(6);
    expect(Object.values(PHASE_DESCRIPTIONS).every(s => s.length > 0)).toBe(true);
  });
});
