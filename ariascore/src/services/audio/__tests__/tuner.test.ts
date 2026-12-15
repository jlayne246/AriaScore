import {pitchReading} from "../tuner";
describe("chromatic pitch reading",()=>{
  it("identifies concert A and middle C",()=>{expect(pitchReading(440)?.name).toBe("A4");expect(pitchReading(440)?.cents).toBeCloseTo(0);expect(pitchReading(261.625565)?.name).toBe("C4");});
  it("handles calibration and cents",()=>{expect(pitchReading(442,442)?.cents).toBeCloseTo(0);expect(pitchReading(440*Math.pow(2,20/1200))?.cents).toBeCloseTo(20);expect(pitchReading(440*Math.pow(2,-20/1200))?.cents).toBeCloseTo(-20);});
  it("rejects invalid readings",()=>{expect(pitchReading(0)).toBeNull();expect(pitchReading(NaN)).toBeNull();});
});
