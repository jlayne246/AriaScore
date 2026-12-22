import type { Phase } from './types';

/** Describe the selected learning stage without implying automatic promotion. */
export const PHASE_DESCRIPTIONS: Record<Phase, string> = {
  exploration: 'Become familiar with the score, its structure and technical demands.',
  acquisition: 'Learn notes, rhythms, fingerings and coordination in manageable sections.',
  consolidation: 'Make passages reliable and connect sections with consistent execution.',
  refinement: 'Polish interpretation, articulation, phrasing and tempo.',
  'performance-ready': 'Rehearse the complete piece under performance conditions.',
  maintenance: 'Revisit a learned piece periodically to maintain fluency and confidence.',
};

export function practiceTime(seconds: number, compact = false): string {
  if (seconds > 0 && seconds < 60) return `${seconds}${compact ? 's' : ' sec'}`;
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`;
  return `${Math.floor(seconds / 60)}${compact ? 'm' : ' min'}`;
}

export function profileScheduleLabel(
  lastReviewedOn: string | null,
  interval: number | null,
  dueLabel: string,
  isDue: boolean,
): string {
  const when = isDue ? 'Due now' : `Next review: ${dueLabel}`;
  if (lastReviewedOn === null) return isDue ? 'First practice pending' : `First practice pending · ${when}`;
  return interval === null ? when : `${when} · ${interval} day interval`;
}

/** Round remaining longer durations up, but show exact seconds in the final minute. */
export function practiceTimeRemaining(goalMinutes: number, elapsedSeconds: number): string {
  const remaining = Math.max(0, goalMinutes * 60 - elapsedSeconds);
  return practiceTime(remaining >= 60 ? Math.ceil(remaining / 60) * 60 : remaining);
}
