import { clampTempo, tapTempo, beatAtFrame, trimAccentMask, toggleAccent, isAccented, pulseAtFrame } from "../metronome";
describe("metronome calculations",()=>{
  it("clamps tempo",()=>{expect(clampTempo(1)).toBe(20);expect(clampTempo(400)).toBe(300);});
  it("averages tap intervals",()=>{expect(tapTempo([0,500,1000,1500])).toBe(120);expect(tapTempo([0])).toBeNull();});
  it("derives the visual beat from native sample position",()=>{expect(beatAtFrame(0,120,4)).toBe(0);expect(beatAtFrame(24000,120,4)).toBe(1);expect(beatAtFrame(96000,120,4)).toBe(0);expect(beatAtFrame(-1,120,4)).toBe(-1);});
});

describe("accent patterns and visual pulse",()=>{
  it("toggles and trims accents",()=>{expect(toggleAccent(1,3)).toBe(9);expect(isAccented(9,3)).toBe(true);expect(trimAccentMask(9,3)).toBe(1);});
  it("tracks beat phase using native frames",()=>{expect(pulseAtFrame(36000,120,4)).toEqual({beat:1,phase:0.5});expect(pulseAtFrame(96000,120,4)).toEqual({beat:0,phase:0});});
});
