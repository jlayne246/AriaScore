import type { Phase, Priority, Rating } from './types';
import { PRIORITY_RANK } from './priority';

type Tone = 'neutral' | 'blue' | 'violet' | 'teal' | 'green' | 'lime' | 'amber' | 'orange' | 'red' | 'indigo';
type Pair = { ink: string; wash: string };

/** Semantic colours intentionally independent of the user's accent. Every tone
 * has a contrasting background/foreground pair for both resolved themes. */
const PALETTE: Record<Tone, { light: Pair; dark: Pair }> = {
  neutral: { light: { ink: '#4C5665', wash: '#E7EBF0' }, dark: { ink: '#B7C2D0', wash: '#303840' } },
  blue: { light: { ink: '#23559A', wash: '#DFEBFC' }, dark: { ink: '#A6CBFF', wash: '#263955' } },
  violet: { light: { ink: '#70409C', wash: '#F1E4FC' }, dark: { ink: '#D8B6FA', wash: '#40304F' } },
  teal: { light: { ink: '#13645F', wash: '#D9F2ED' }, dark: { ink: '#91E1D4', wash: '#203F3D' } },
  green: { light: { ink: '#23623B', wash: '#DFF2E2' }, dark: { ink: '#A5E4B5', wash: '#254234' } },
  lime: { light: { ink: '#426214', wash: '#E9F2D4' }, dark: { ink: '#C5E68D', wash: '#364126' } },
  amber: { light: { ink: '#80510B', wash: '#FFF0CE' }, dark: { ink: '#F6D08C', wash: '#4C3923' } },
  orange: { light: { ink: '#913D13', wash: '#FCE6D8' }, dark: { ink: '#FFBB96', wash: '#513326' } },
  red: { light: { ink: '#A02D3D', wash: '#FCE3E7' }, dark: { ink: '#FFADB8', wash: '#502D38' } },
  indigo: { light: { ink: '#434D99', wash: '#E7E9FD' }, dark: { ink: '#BBC4FF', wash: '#333957' } },
};

const PHASE_TONES: Record<Phase, Tone> = {
  exploration: 'violet',
  acquisition: 'blue',
  consolidation: 'teal',
  refinement: 'amber',
  'performance-ready': 'green',
  maintenance: 'indigo',
};
const DIFFICULTY_TONES: Tone[] = ['neutral','green','lime','amber','orange','red'];
const PROFICIENCY_TONES: Tone[] = ['neutral','red','orange','amber','teal','green'];
const PRIORITY_TONES: Tone[] = ['neutral','blue','teal','orange','red'];

export const phaseTone = (phase: Phase) => PHASE_TONES[phase];
export const difficultyTone = (rating: Rating | null) => DIFFICULTY_TONES[rating ?? 0];
export const proficiencyTone = (rating: Rating | null) => PROFICIENCY_TONES[rating ?? 0];
export const priorityTone = (priority: Priority) => PRIORITY_TONES[PRIORITY_RANK[priority] - 1];
export type PracticeTone = Tone;
export const practiceColours = (tone: PracticeTone, isDark: boolean) => PALETTE[tone][isDark ? 'dark' : 'light'];
