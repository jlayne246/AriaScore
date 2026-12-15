export const clampTempo = (value: number) => Math.max(20, Math.min(300, Math.round(value)));
export function tapTempo(taps: number[]): number | null {
  if (taps.length < 2) return null;
  const duration = taps[taps.length-1] - taps[0];
  return duration > 0 ? clampTempo(60000 * (taps.length-1) / duration) : null;
}
export function beatAtFrame(frame: number, bpm: number, beats: number): number {
  if (frame < 0) return -1;
  const barFrames = Math.round(48000 * 60 * beats / bpm);
  const offset = frame % barFrames;
  return Math.min(beats-1, Math.floor(offset * beats / barFrames));
}

export const beatUnits = [{label:"Minim",symbol:"𝅗𝅥",value:2},{label:"Dotted minim",symbol:"𝅗𝅥.",value:2.5},{label:"Crotchet",symbol:"♩",value:4},{label:"Dotted crotchet",symbol:"♩.",value:4.5},{label:"Quaver",symbol:"♪",value:8}] as const;
export function trimAccentMask(mask: number, beats: number): number { return mask & ((1 << beats)-1); }
export function toggleAccent(mask: number, beat: number): number { return mask ^ (1 << beat); }
export function isAccented(mask: number, beat: number): boolean { return beat >= 0 && (mask & (1 << beat)) !== 0; }
export function pulseAtFrame(frame: number,bpm:number,beats:number): {beat:number;phase:number} {
  if(frame<0)return {beat:-1,phase:1};
  const bar=Math.round(48000*60*beats/bpm);
  const position=(frame%bar)*beats/bar;
  return {beat:Math.min(beats-1,Math.floor(position)),phase:position%1};
}

export interface SubdivisionNotation {
  denominator: number;
  dotted: boolean;
  tuplet?: string;
  label: string;
}
// For dotted beats, binary subdivisions retain the dot; ternary divisions
// are ordinary notes. Four equal divisions of a dotted beat are dotted notes.
export function subdivisionNotation(unit: number, divisions: number): SubdivisionNotation {
  const dotted = unit === 2.5 || unit === 4.5;
  const base = Math.floor(unit);
  const denominator = base * (divisions === 3 && dotted ? 2 : divisions === 3 ? 2 : divisions);
  const resultDotted = dotted && divisions !== 3;
  const triplet = divisions === 3 && !dotted;
  const names: Record<number,string> = {2:"Minim",4:"Crotchet",8:"Quaver",16:"Semiquaver",32:"Demisemiquaver"};
  const name = (resultDotted ? "Dotted " : "") + (names[denominator] ?? "Note");
  return {denominator,dotted:resultDotted,tuplet:triplet?"3":undefined,label:divisions===1?"None":triplet?name+" triplets":divisions+" "+name.toLowerCase()+"s"};
}
