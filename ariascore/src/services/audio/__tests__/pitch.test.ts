import {noteFrequency,noteName,octaveKeys} from "../pitch";
describe("pitch reference",()=>{
  it("calculates equal tempered notes",()=>{expect(noteFrequency(69)).toBe(440);expect(noteFrequency(81)).toBe(880);expect(noteFrequency(69,442)).toBe(442);expect(noteFrequency(60)).toBeCloseTo(261.6256,3);});
  it("labels and maps piano keys",()=>{expect(noteName(60)).toBe("C4");expect(noteName(61)).toBe("C♯4");expect(octaveKeys(4).white).toEqual([60,62,64,65,67,69,71]);expect(octaveKeys(4).black.map(k=>k.midi)).toEqual([61,63,66,68,70]);});
});
