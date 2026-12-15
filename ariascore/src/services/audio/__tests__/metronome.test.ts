import { clampTempo, tapTempo, beatAtFrame } from "../metronome";
describe("metronome calculations",()=>{
  it("clamps tempo",()=>{expect(clampTempo(1)).toBe(20);expect(clampTempo(400)).toBe(300);});
  it("averages tap intervals",()=>{expect(tapTempo([0,500,1000,1500])).toBe(120);expect(tapTempo([0])).toBeNull();});
  it("derives the visual beat from native sample position",()=>{expect(beatAtFrame(0,120,4)).toBe(0);expect(beatAtFrame(24000,120,4)).toBe(1);expect(beatAtFrame(96000,120,4)).toBe(0);expect(beatAtFrame(-1,120,4)).toBe(-1);});
});
