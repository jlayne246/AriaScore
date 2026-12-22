import { difficultyTone, phaseTone, practiceColours, priorityTone, proficiencyTone } from '../colours';
import { PRIORITIES } from '../priority';
import type { Phase, Rating } from '../types';

const ratings: (Rating | null)[] = [null, 1, 2, 3, 4, 5];
const phases: Phase[] = ['exploration','acquisition','consolidation','refinement','performance-ready','maintenance'];

function luminance(hex: string): number {
  const [r,g,b] = [1,3,5].map(i => {
    const v = parseInt(hex.slice(i,i+2),16)/255;
    return v <= 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4;
  });
  return 0.2126*r+0.7152*g+0.0722*b;
}

describe('practice colour coding', () => {
  test('each scale has a distinct tone for every level, including unrated', () => {
    expect(new Set(ratings.map(difficultyTone)).size).toBe(6);
    expect(new Set(ratings.map(proficiencyTone)).size).toBe(6);
    expect(new Set(phases.map(phaseTone)).size).toBe(6);
    expect(new Set(PRIORITIES.map(priorityTone)).size).toBe(5);
  });
  test('unrated values are neutral and higher proficiency reverses difficulty colours', () => {
    expect(difficultyTone(null)).toBe('neutral');
    expect(proficiencyTone(null)).toBe('neutral');
    expect(difficultyTone(5)).toBe(proficiencyTone(1));
    expect(difficultyTone(1)).toBe(proficiencyTone(5));
  });
  const tones = [...new Set([...ratings.map(difficultyTone), ...ratings.map(proficiencyTone), ...phases.map(phaseTone), ...PRIORITIES.map(priorityTone)])];
  test.each(tones)('%s has at least 4.5:1 text contrast in both themes', tone => {
    for (const dark of [false,true]) {
      const {ink,wash} = practiceColours(tone,dark);
      const levels = [luminance(ink),luminance(wash)].sort((a,b)=>b-a);
      expect((levels[0]+0.05)/(levels[1]+0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
