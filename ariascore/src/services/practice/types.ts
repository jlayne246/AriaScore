/** Local-first practice domain. No React Native, storage, or clock dependencies. */
export type Rating = 1 | 2 | 3 | 4 | 5;
export type Phase =
  | 'exploration' | 'acquisition' | 'consolidation'
  | 'refinement' | 'performance-ready' | 'maintenance';
export type ReviewOutcome = 'again' | 'hard' | 'good' | 'easy';
export type Priority = 'very-low' | 'low' | 'normal' | 'high' | 'very-high';
/** YYYY-MM-DD in the musician's local calendar, not a UTC instant. */
export type LocalDay = string;

export interface TargetIdentity {
  musicId: number;
  segmentId: string | null;
  /** null = all parts; explicit sets contain stable opaque atomic part IDs. */
  partIds: readonly string[] | null;
}

export interface ReviewState {
  phase: Phase;
  difficulty: Rating | null;
  proficiency: Rating | null;
  retentionIntervalDays: number | null;
  lastReviewedOn: LocalDay | null;
  retentionDueOn: LocalDay | null;
}

export interface ReviewScheme {
  initial: Record<Phase, number>;
  maximum: Record<Phase, number>;
}

export interface ReviewInput {
  today: LocalDay;
  outcome: ReviewOutcome;
  /** No implicit phase promotion: the musician owns phase and proficiency. */
  state: ReviewState;
  scheme?: ReviewScheme;
}

export interface ReviewResult extends ReviewState {
  algorithmVersion: 'practice-heuristic-v1' | 'practice-custom-v1';
  scheme?: ReviewScheme;
}
