import { reviewTarget, planReview } from '../../src/services/practice/scheduler.ts';

function sequence(label, phase, difficulty, proficiency, outcomes) {
  let s = {phase, difficulty, proficiency, retentionIntervalDays:null, lastReviewedOn:null, retentionDueOn:null};
  let today = '2026-12-21';
  const rows = [];
  for (const outcome of outcomes) {
    s = reviewTarget({state:s, outcome, today});
    rows.push({target:label, reviewed:today, outcome, interval:s.retentionIntervalDays, next:s.retentionDueOn});
    today=s.retentionDueOn;
  }
  return { rows, state:s };
}
const pedals = sequence('Fugue pp. 3–4 / pedals','acquisition',5,2,['again','hard','good','good','easy','good']);
const manuals = sequence('Fugue pp. 3–4 / manuals','consolidation',3,3,['good','good','easy','good']);
const hymn = sequence('Familiar hymn / all parts','maintenance',2,5,['good','easy','again','good']);
console.table([...pedals.rows,...manuals.rows,...hymn.rows]);
const due = planReview({state:hymn.state,today:hymn.state.lastReviewedOn,priority:'high',
  deadlineOn:hymn.state.lastReviewedOn,overrideOn:null});
console.log('Extra rehearsal for a same-day service:',due);
