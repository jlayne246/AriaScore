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
