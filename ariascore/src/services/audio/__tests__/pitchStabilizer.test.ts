import {createPitchStabilizer} from "../tuner";
describe("pitch stabilizer",()=>{
 test("ignores transient octave errors",()=>{
  const p=createPitchStabilizer();
  expect(p.update(440,0)).toBe(440);
  expect(p.update(220,65)).toBe(440);
  expect(p.update(220,130)).toBe(440);
  expect(p.update(440,195)).toBe(440);
 });
 test("accepts a genuine sustained octave transition",()=>{
  const p=createPitchStabilizer();p.update(440,0);
  for(let i=1;i<4;i++)expect(p.update(880,i*65)).toBe(440);
  expect(p.update(880,260)).toBe(880);
 });
 test("accepts ordinary note changes promptly",()=>{
  const p=createPitchStabilizer();p.update(440,0);
  expect(p.update(494,65)).toBe(440);
  expect(p.update(494,130)).toBe(494);
 });
 test("smooths small changes and clears after silence",()=>{
  const p=createPitchStabilizer();p.update(440,0);
  const next=p.update(442,65);
  expect(next).toBeGreaterThan(440);expect(next).toBeLessThan(442);
  expect(p.update(0,130)).toBe(next);
  expect(p.update(0,260)).toBe(0);
  expect(p.update(220,325)).toBe(220);
 });
});
