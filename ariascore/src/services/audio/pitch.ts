export const noteNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"] as const;
export function noteFrequency(midi:number,a4=440) { return a4*Math.pow(2,(midi-69)/12); }
export function noteName(midi:number) { return noteNames[((midi%12)+12)%12]+(Math.floor(midi/12)-1); }
export function octaveKeys(octave:number) {
  const start=(octave+1)*12;
  return {white:[0,2,4,5,7,9,11].map(n=>start+n),black:[{offset:1,after:0},{offset:3,after:1},{offset:6,after:3},{offset:8,after:4},{offset:10,after:5}].map(k=>({midi:start+k.offset,after:k.after}))};
}
