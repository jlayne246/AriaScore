import { defaultReviewScheme, reviewTarget, validateReviewScheme } from '../scheduler';
import type { ReviewState } from '../types';
const state: ReviewState={phase:'consolidation',difficulty:null,proficiency:null,retentionIntervalDays:null,lastReviewedOn:null,retentionDueOn:null};
describe('custom review scheme',()=>{
  test('recommended schedule is unchanged',()=>expect(reviewTarget({today:'2026-12-22',state,outcome:'good'})).toMatchObject({retentionIntervalDays:4,algorithmVersion:'practice-heuristic-v1'}));
  test('custom initial interval and snapshot',()=>{const scheme=defaultReviewScheme();scheme.initial.consolidation=8;const result=reviewTarget({today:'2026-12-22',state,outcome:'good',scheme});expect(result).toMatchObject({retentionIntervalDays:8,retentionDueOn:'2026-12-30',algorithmVersion:'practice-custom-v1',scheme});});
  test('maximum and failed recovery remain bounded',()=>{const scheme=defaultReviewScheme();scheme.maximum.consolidation=5;const old={...state,retentionIntervalDays:10,lastReviewedOn:'2026-12-12',retentionDueOn:'2026-12-22'};expect(reviewTarget({today:'2026-12-22',state:old,outcome:'easy',scheme}).retentionIntervalDays).toBe(5);expect(reviewTarget({today:'2026-12-22',state:old,outcome:'again',scheme}).retentionIntervalDays).toBeLessThanOrEqual(3);});
  test('invalid intervals are rejected',()=>{const scheme=defaultReviewScheme();scheme.initial.exploration=4;expect(()=>validateReviewScheme(scheme)).toThrow();});
});
