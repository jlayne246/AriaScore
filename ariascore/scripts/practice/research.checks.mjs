import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewTarget, planReview, addDays, daysBetween } from '../../src/services/practice/scheduler.ts';
import { targetKey, validPracticeRange } from '../../src/services/practice/target.ts';

const fresh = (overrides = {}) => ({
  phase: 'consolidation', difficulty: null, proficiency: null,
  retentionIntervalDays: null, lastReviewedOn: null, retentionDueOn: null, ...overrides
});
const review = (state, outcome = 'good', today = '2026-12-21') =>
  reviewTarget({ today, outcome, state });
const plan = (state, overrides = {}) => planReview({
  state, today: '2026-12-21', priority: 'normal', deadlineOn: null, overrideOn: null, ...overrides
});
const key = (partIds, segmentId = null, musicId = 1) => targetKey({ musicId, segmentId, partIds });

test('whole score is distinct from explicit parts and passages', () => {
  assert.notEqual(key(null), key(['rh', 'lh', 'pedal']));
  assert.notEqual(key(null), key(null, 'fugue'));
  assert.notEqual(key(null), key(null, null, 2));
});
test('part order and duplicates cannot create duplicate combinations', () => {
  assert.equal(key(['rh', 'pedal']), key(['pedal', 'rh', 'rh']));
  assert.notEqual(key(['rh']), key(['rh', 'pedal']));
});
test('empty selections and invalid IDs are rejected', () => {
  assert.throws(() => key([])); assert.throws(() => key(['']));
  assert.throws(() => key(null, ' ')); assert.throws(() => key(null, null, 0));
});
test('page ranges are inclusive, integer and within score bounds', () => {
  assert.equal(validPracticeRange(1, 1, 1), true);
  assert.equal(validPracticeRange(3, 7, 7), true);
  for (const r of [[0,1,4],[4,3,7],[1,8,7],[1.5,3,4],[1,1,0]])
    assert.equal(validPracticeRange(...r), false);
});
test('unknown difficulty/proficiency have a neutral effect', () => {
  assert.equal(review(fresh()).retentionIntervalDays, 4);
  assert.equal(review(fresh({difficulty:3, proficiency:3})).retentionIntervalDays, 4);
});
test('initial interval reflects phase, difficulty and proficiency', () => {
  assert.ok(review(fresh({phase:'maintenance'})).retentionIntervalDays > review(fresh({phase:'acquisition'})).retentionIntervalDays);
  assert.ok(review(fresh({difficulty:5, proficiency:1})).retentionIntervalDays < review(fresh({difficulty:1, proficiency:5})).retentionIntervalDays);
});
test('four outcomes have ordered initial intervals', () => {
  const intervals = ['again','hard','good','easy'].map(o => review(fresh({phase:'refinement'}), o).retentionIntervalDays);
  assert.deepEqual(intervals, [2,5,7,11]);
});
test('a weak review shrinks the interval; strong review grows within caps', () => {
  const s = review(fresh({phase:'maintenance'}));
  const later = s.retentionDueOn;
  assert.ok(review(s,'again',later).retentionIntervalDays < s.retentionIntervalDays);
  assert.ok(review(s,'hard',later).retentionIntervalDays < s.retentionIntervalDays);
  assert.ok(review(s,'good',later).retentionIntervalDays > s.retentionIntervalDays);
  assert.ok(review(s,'easy',later).retentionIntervalDays <= s.retentionIntervalDays * 1.8);
});
test('same-day repeated successful practice cannot inflate spacing', () => {
  let s = review(fresh(), 'good');
  for (let i = 0; i < 20; i++) s = review(s,'easy');
  assert.equal(s.retentionIntervalDays, 4);
  assert.equal(s.retentionDueOn, '2026-12-25');
});
test('early deadline session does not extend retention; poor session can shorten', () => {
  const s = review(fresh({phase:'maintenance'}));
  const early = review(s, 'easy', '2026-12-23');
  assert.equal(early.retentionDueOn, s.retentionDueOn);
  assert.equal(early.retentionIntervalDays, s.retentionIntervalDays);
  assert.ok(review(s, 'again', '2026-12-23').retentionDueOn < s.retentionDueOn);
});
test('missed date does not impose an arbitrary penalty', () => {
  const s = review(fresh());
  const onTime = review(s,'good',s.retentionDueOn);
  const overdue = review(s,'good',addDays(s.retentionDueOn,5));
  assert.equal(onTime.retentionIntervalDays, overdue.retentionIntervalDays);
});
test('intervals never drop below one day or grow beyond maintenance cap', () => {
  let weak = fresh(), strong = fresh({phase:'maintenance'});
  let day = '2026-12-21';
  for (let i=0;i<50;i++) { weak=review(weak,'again',day); day=weak.retentionDueOn; }
  assert.equal(weak.retentionIntervalDays,1);
  day='2026-12-21';
  for (let i=0;i<50;i++) { strong=review(strong,'easy',day); day=strong.retentionDueOn; }
  assert.equal(strong.retentionIntervalDays,90);
});
test('phase is explicit; reviews never promote it or overwrite ratings', () => {
  const s = fresh({phase:'acquisition',difficulty:4,proficiency:2});
  const next = review(s,'easy');
  assert.equal(next.phase,s.phase); assert.equal(next.difficulty,4); assert.equal(next.proficiency,2);
  assert.equal(next.algorithmVersion,'practice-heuristic-v1');
  assert.equal(s.retentionDueOn,null);
});
test('phase regression caps previously long intervals', () => {
  const s = review(fresh({phase:'maintenance'}));
  const next = review({...s,phase:'acquisition'}, 'good','2026-12-22');
  assert.ok(next.retentionIntervalDays <= 7);
});
test('deadlines can advance a planned practice without changing retention', () => {
  const s = review(fresh({phase:'maintenance'}));
  const p = plan(s,{deadlineOn:'2026-12-27'});
  assert.equal(p.dueOn,'2026-12-25');
  assert.equal(p.reason,'performance-deadline');
  assert.equal(p.retentionDueOn,s.retentionDueOn);
});
test('same-day and passed deadlines, manual overrides and unknown targets', () => {
  const s=review(fresh());
  assert.equal(plan(s,{deadlineOn:'2026-12-21'}).isDue,true);
  assert.equal(plan(s,{deadlineOn:'2026-12-20'}).dueOn,s.retentionDueOn);
  assert.equal(plan(s,{overrideOn:'2026-12-31'}).reason,'manual-override');
  assert.equal(plan(s,{overrideOn:'2026-12-31'}).isDue,false);
  assert.equal(plan(fresh()).reason,'new-target');
  assert.equal(plan(fresh()).isDue,true);
});
test('overdue targets retain original due date and report lateness', () => {
  const s=review(fresh(), 'good','2026-12-01');
  assert.equal(plan(s).dueOn,'2026-12-05'); assert.equal(plan(s).overdueDays,16);
});
test('priority is separate from date and interval', () => {
  const s=review(fresh());
  assert.equal(plan(s,{priority:'high'}).dueOn,plan(s,{priority:'low'}).dueOn);
  assert.equal(plan(s,{priority:'high'}).priority,'high');
});
test('calendar days cross leap dates, year boundaries and DST', () => {
  assert.equal(addDays('2028-02-28',1),'2028-02-29');
  assert.equal(addDays('2026-12-31',1),'2027-01-01');
  assert.equal(daysBetween('2026-03-07','2026-03-10'),3);
  assert.equal(daysBetween('2026-11-01','2026-11-03'),2);
});
test('invalid calendar days and reversed review dates fail fast', () => {
  assert.throws(()=>addDays('2026-02-29',1));
  assert.throws(()=>addDays('2026-13-01',1));
  assert.throws(()=>review(review(fresh()),'good','2026-12-20'));
  assert.throws(()=>review(fresh({difficulty:0})));
  assert.throws(()=>review(fresh(),'invalid'));
});
test('difficult one-day targets can progress after successful due-day reviews', () => {
  let s = review(fresh({phase:'acquisition',difficulty:5,proficiency:1}),'again');
  s = review(s,'good',s.retentionDueOn);
  assert.equal(s.retentionIntervalDays,2);
  s = review(s,'good',s.retentionDueOn);
  assert.ok(s.retentionIntervalDays > 2);
});
test('Again on a long-maintained score triggers a prompt recovery review', () => {
  const s = review(fresh({phase:'maintenance',difficulty:1,proficiency:5}),'easy');
  assert.ok(review(s,'again',s.retentionDueOn).retentionIntervalDays <= 3);
});

test('suggested tempo starts conservatively and progresses only after strong outcomes', async () => {
  const { suggestedPracticeTempo } = await import('../../src/services/practice/tempo.ts');
  assert.equal(suggestedPracticeTempo(100), 75);
  assert.equal(suggestedPracticeTempo(100, {achievedTempo:80,outcome:'good'}), 85);
  assert.equal(suggestedPracticeTempo(100, {achievedTempo:80,outcome:'hard'}), 80);
  assert.equal(suggestedPracticeTempo(100, {achievedTempo:98,outcome:'easy'}), 100);
  assert.equal(suggestedPracticeTempo(20), 20);
});
