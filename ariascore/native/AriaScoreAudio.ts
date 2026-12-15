import { requireOptionalNativeModule } from "expo";
export interface MetronomeConfig { bpm: number; beats: number; subdivision: number; accent: boolean; volume: number }
interface AudioModule {
  startMetronome(bpm: number, beats: number, subdivision: number, accent: boolean, volume: number): Promise<void>;
  stopMetronome(): Promise<void>;
  setMetronomeVolume(volume: number): Promise<void>;
  metronomeFrame(): Promise<number>;
}
const native = requireOptionalNativeModule<AudioModule>("AriaScoreAudio");
export const audioAvailable = native != null;
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}
export function startMetronome(c: MetronomeConfig) {
  return serial(async () => {
    if (!native) throw new Error("Install a developer build containing the AriaScore audio module.");
    await native.startMetronome(c.bpm,c.beats,c.subdivision,c.accent,c.volume);
  });
}
export function stopMetronome() { return serial(async () => { await native?.stopMetronome(); }); }
export function setMetronomeVolume(volume: number) { return serial(async () => { await native?.setMetronomeVolume(volume); }); }
export async function metronomeFrame() { return native ? native.metronomeFrame() : -1; }
