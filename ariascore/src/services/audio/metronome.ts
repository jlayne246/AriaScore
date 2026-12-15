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
