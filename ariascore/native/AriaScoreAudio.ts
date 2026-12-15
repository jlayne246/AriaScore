import { requireOptionalNativeModule } from "expo";
export interface MetronomeConfig { bpm: number; beats: number; subdivision: number; accentMask: number; volume: number }
interface AudioModule {
  startMetronome(bpm: number, beats: number, subdivision: number, accent: boolean, volume: number): Promise<void>;
  startMetronomePattern?(bpm: number, beats: number, subdivision: number, accentMask: number, volume: number): Promise<void>;
  stopMetronome(): Promise<void>;
  setMetronomeVolume(volume: number): Promise<void>;
  metronomeFrame(): Promise<number>;
  playTone?(frequency: number, duration: number, volume: number, piano: boolean): Promise<void>;
  stopTone?(): Promise<void>;
  noteOn?(note:number,frequency:number,volume:number): Promise<void>;
  noteOff?(note:number): Promise<void>;
  allNotesOff?(): Promise<void>;
  requestTunerPermission?(): Promise<boolean>;
  startTuner?(): Promise<void>;
  stopTuner?(): Promise<void>;
  tunerFrequency?(): Promise<number>;
}
const native = requireOptionalNativeModule<AudioModule>("AriaScoreAudio");
export const audioAvailable = native != null;
export const customAccentsAvailable = typeof native?.startMetronomePattern === "function";
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}
export function startMetronome(c: MetronomeConfig) {
  return serial(async () => {
    if (!native) throw new Error("Install a developer build containing the AriaScore audio module.");
    if (native.startMetronomePattern) {
      await native.startMetronomePattern(c.bpm,c.beats,c.subdivision,c.accentMask,c.volume);
    } else {
      if (c.accentMask > 1) throw new Error("Custom accents require a newer native build.");
      await native.startMetronome(c.bpm,c.beats,c.subdivision,c.accentMask === 1,c.volume);
    }
  });
}
export function stopMetronome() { return serial(async () => { await native?.stopMetronome(); }); }
export function setMetronomeVolume(volume: number) { return serial(async () => { await native?.setMetronomeVolume(volume); }); }
export async function metronomeFrame() { return native ? native.metronomeFrame() : -1; }

export const tonesAvailable = typeof native?.playTone === "function" && typeof native?.stopTone === "function";
export function playTone(frequency:number,duration:number,volume:number,piano=false) {
  return serial(async()=> {
    if (!native?.playTone) throw new Error("Pitch and keyboard require a newer developer build.");
    await native.playTone(frequency,duration,volume,piano);
  });
}
export function stopTone() { return serial(async()=>{await native?.stopTone?.();}); }

export const polyphonyAvailable=typeof native?.noteOn==="function"&&typeof native?.noteOff==="function"&&typeof native?.allNotesOff==="function";
export function noteOn(note:number,frequency:number,volume:number){return serial(async()=>{if(!native?.noteOn)throw new Error("New native build required.");await native.noteOn(note,frequency,volume);});}
export function noteOff(note:number){return serial(async()=>{await native?.noteOff?.(note);});}
export function allNotesOff(){return serial(async()=>{await native?.allNotesOff?.();});}

export const tunerAvailable=typeof native?.startTuner==="function"&&typeof native?.stopTuner==="function"&&typeof native?.tunerFrequency==="function";
export function requestTunerPermission(){return native?.requestTunerPermission?.()??Promise.resolve(false);}
export function startTuner(){return serial(async()=>{if(!native?.startTuner)throw new Error("New native build required.");await native.startTuner();});}
export function stopTuner(){return serial(async()=>{await native?.stopTuner?.();});}
export function tunerFrequency(){return native?.tunerFrequency?.()??Promise.resolve(0);}
