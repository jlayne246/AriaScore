import type { LocalDay, Phase, Priority, ReviewInput, ReviewResult, ReviewState, ReviewScheme } from './types';

const DAY_MS = 86_400_000;
const BASE: Record<Phase, number> = {
  exploration: 1, acquisition: 2, consolidation: 4,
  refinement: 7, 'performance-ready': 14, maintenance: 30,
};
const MAX: Record<Phase, number> = {
  exploration: 3, acquisition: 7, consolidation: 14,
  refinement: 28, 'performance-ready': 60, maintenance: 90,
};
export const PHASE_ORDER: readonly Phase[] = ['exploration','acquisition','consolidation','refinement','performance-ready','maintenance'];
export function defaultReviewScheme(): ReviewScheme {
  return {initial:{...BASE}, maximum:{...MAX}};
}
export function validateReviewScheme(scheme: ReviewScheme): void {
  for (const phase of PHASE_ORDER) {
    const initial=scheme?.initial?.[phase], maximum=scheme?.maximum?.[phase];
    if (!Number.isInteger(initial)||!Number.isInteger(maximum)||initial<1||maximum>365||maximum<initial)
      throw new Error('Each phase needs whole-day intervals from 1 to 365, with maximum at least initial.');
  }
}
const GROWTH = { again: 0.4, hard: 0.8, good: 1.25, easy: 1.6 } as const;
const INITIAL = { again: 0.35, hard: 0.65, good: 1, easy: 1.5 } as const;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function dayIndex(day: LocalDay): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Invalid local calendar date');
  const ms = Date.parse(day + 'T00:00:00Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== day) {
    throw new Error('Invalid local calendar date');
  }
  return ms / DAY_MS;
}

export function daysBetween(from: LocalDay, to: LocalDay): number {
  return dayIndex(to) - dayIndex(from);
}
export function addDays(day: LocalDay, n: number): LocalDay {
  if (!Number.isSafeInteger(n)) throw new Error('Invalid day offset');
  return new Date((dayIndex(day) + n) * DAY_MS).toISOString().slice(0, 10);
}

function validateState(s: ReviewState): void {
  if (!Object.prototype.hasOwnProperty.call(BASE, s.phase)) throw new Error('Unknown learning phase');
  for (const value of [s.difficulty, s.proficiency]) {
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > 5)) {
      throw new Error('Invalid rating');
    }
  }
  if (s.retentionIntervalDays !== null &&
      (!Number.isSafeInteger(s.retentionIntervalDays) || s.retentionIntervalDays < 1)) {
    throw new Error('Invalid review interval');
  }
  if (s.lastReviewedOn !== null) dayIndex(s.lastReviewedOn);
  if (s.retentionDueOn !== null) dayIndex(s.retentionDueOn);
}

/**
 * Research heuristic, not a validated memory model.
 * Call only for an explicitly reviewed, completed target. Deadlines/priority
 * are deliberately absent: they affect planning, not retention.
 */
export function reviewTarget({ today, outcome, state, scheme }: ReviewInput): ReviewResult {
  if(scheme) validateReviewScheme(scheme);
  const base=scheme?.initial??BASE, maximum=scheme?.maximum??MAX;
  dayIndex(today);
  validateState(state);
  if (!Object.prototype.hasOwnProperty.call(GROWTH, outcome)) throw new Error('Invalid review outcome');
  const elapsed = state.lastReviewedOn === null ? null : daysBetween(state.lastReviewedOn, today);
  if (elapsed !== null && elapsed < 0) throw new Error('Review predates previous review');
  const difficultyFactor = state.difficulty === null ? 1 : 1 + (3 - state.difficulty) * 0.10;
  const proficiencyFactor = state.proficiency === null ? 1 : 1 + (state.proficiency - 3) * 0.12;
  const previous = state.retentionIntervalDays;
  const successful = outcome === 'good' || outcome === 'easy';
  // An extra rehearsal before the review date is not evidence of longer retention.
  const early = successful && previous !== null && state.retentionDueOn !== null
    && daysBetween(today, state.retentionDueOn) > 0;
  let interval: number;
  let due: LocalDay;
  if (early) {
    interval = Math.min(previous, maximum[state.phase]);
    const cap = addDays(today, interval);
    due = dayIndex(state.retentionDueOn!) <= dayIndex(cap) ? state.retentionDueOn! : cap;
  } else if (elapsed === 0 && successful && previous !== null) {
    // Do not turn repeated same-day drills into exponential spacing growth.
    interval = Math.min(previous, maximum[state.phase]);
    due = addDays(today, interval);
  } else {
    const raw = previous === null
      ? base[state.phase] * INITIAL[outcome] * difficultyFactor * proficiencyFactor
      : previous * (successful
        ? 1 + (GROWTH[outcome] - 1) * difficultyFactor * proficiencyFactor
        : GROWTH[outcome]);
    interval = clamp(Math.round(raw), 1, maximum[state.phase]);
    if (previous !== null) {
      interval = successful
        ? clamp(Math.max(interval, previous + 1), 1, Math.min(maximum[state.phase], Math.max(previous + 1, Math.floor(previous * 1.8))))
        : Math.min(interval, Math.max(1, previous - 1));
    }
    // A failed recall needs prompt recovery even for long-maintained repertoire.
    if (outcome === 'again') interval = Math.min(interval, 3);
    due = addDays(today, interval);
  }
  return { ...state, retentionIntervalDays: interval, retentionDueOn: due,
    lastReviewedOn: today, algorithmVersion: scheme ? 'practice-custom-v1' : 'practice-heuristic-v1', ...(scheme?{scheme}: {}) };
}

export interface PlanningInput {
  today: LocalDay;
  state: ReviewState;
  priority: Priority;
  deadlineOn: LocalDay | null;
  /** User deferral/explicit rescheduling overrides the suggested due day. */
  overrideOn: LocalDay | null;
}

export function planReview({ today, state, deadlineOn, priority, overrideOn }: PlanningInput) {
  dayIndex(today);
  validateState(state);
  if (deadlineOn !== null) dayIndex(deadlineOn);
  if (overrideOn !== null) dayIndex(overrideOn);
  const retentionDue = state.retentionDueOn ?? today;
  let due = retentionDue;
  let reason: 'new-target' | 'retention-review' | 'performance-deadline' | 'manual-override' =
    state.retentionDueOn === null ? 'new-target' : 'retention-review';
  if (deadlineOn !== null && daysBetween(today, deadlineOn) >= 0) {
    const daysLeft = daysBetween(today, deadlineOn);
    const deadlineReview = addDays(today, daysLeft <= 2 ? 0 : daysLeft - 2);
    if (dayIndex(deadlineReview) < dayIndex(due)) {
      due = deadlineReview;
      reason = 'performance-deadline';
    }
  }
  if (overrideOn !== null) { due = overrideOn; reason = 'manual-override'; }
  const overdueDays = Math.max(0, daysBetween(due, today));
  return { dueOn: due, isDue: daysBetween(due, today) >= 0, overdueDays,
    reason, priority, retentionDueOn: state.retentionDueOn };
}
