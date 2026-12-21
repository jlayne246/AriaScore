import type { ReviewOutcome } from './types';

/** Conservative, user-adjustable starting tempo; never exceeds the goal. */
export function suggestedPracticeTempo(goal: number, previous?: {achievedTempo: number; outcome: ReviewOutcome | null}): number {
  const achieved = previous?.achievedTempo;
  const increase = previous?.outcome === 'good' || previous?.outcome === 'easy' ? 5 : 0;
  return Math.min(goal, Math.max(20, achieved === undefined ? Math.round(goal * .75) : achieved + increase));
}
