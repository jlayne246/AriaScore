import { audioCalibration } from "../src/services/audio/calibration";
import { AppState } from "react-native";
import { requireOptionalNativeModule } from "expo";
export interface MetronomeConfig { bpm: number; beats: number; subdivision: number; accentMask: number; volume: number }
interface AudioModule {
  configureAudio?(values:Record<string,number>): Promise<void>;
  startMetronome(bpm: number, beats: number, subdivision: number, accent: boolean, volume: number): Promise<void>;
  startMetronomePattern?(bpm: number, beats: number, subdivision: number, accentMask: number, volume: number): Promise<void>;
  stopMetronome(): Promise<void>;
  setMetronomeVolume(volume: number): Promise<void>;
  metronomeFrame(): Promise<number>;
  playTone?(frequency: number, duration: number, volume: number, piano: boolean): Promise<void>;
  stopTone?(): Promise<void>;
  noteOn?(note:number,frequency:number,volume:number): Promise<void>;
  noteOff?(note:number): Promise<void>;
  releaseNote?(note:number,volume:number): Promise<void>;
  strikeNote?(note:number,frequency:number,volume:number): Promise<void>;
  allNotesOff?(): Promise<void>;
  requestTunerPermission?(): Promise<boolean>;
  startTuner?(): Promise<void>;
  stopTuner?(): Promise<void>;
  tunerFrequency?(): Promise<number>;
  tunerLevel?(): Promise<number>;
  setTunerSensitivity?(level:number): Promise<void>;
  loadMedia?(uri:string): Promise<void>;
  playMedia?(): Promise<void>;
  pauseMedia?(): Promise<void>;
  seekMedia?(seconds:number): Promise<void>;
  mediaSpeed?(speed:number): Promise<void>;
  mediaStatus?(): Promise<{position:number;duration:number;playing:boolean}>;
  closeMedia?(): Promise<void>;
  startRecording?(uri:string): Promise<void>;
  stopRecording?(): Promise<void>;
  audioEpoch?(): Promise<number>;
}
const native = requireOptionalNativeModule<AudioModule>("AriaScoreAudio");
export const audioAvailable = native != null;
export const customAccentsAvailable = typeof native?.startMetronomePattern === "function";
let queue: Promise<unknown> = Promise.resolve();
let calibrated=false;
async function ensureCalibration(){if(!calibrated&&native?.configureAudio){await native.configureAudio(audioCalibration);calibrated=true;}}
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run=async()=>{await ensureCalibration();return work();};
  const next = queue.then(run, run);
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

export const mediaAvailable=typeof native?.loadMedia==="function"&&typeof native?.startRecording==="function";
export function loadMedia(uri:string){return serial(async()=>{if(!native?.loadMedia)throw new Error("New native build required.");await native.loadMedia(uri);});}
export function playMedia(){return serial(async()=>{await native?.playMedia?.();});}
export function pauseMedia(){return serial(async()=>{await native?.pauseMedia?.();});}
export function seekMedia(seconds:number){return serial(async()=>{await native?.seekMedia?.(seconds);});}
export function mediaSpeed(speed:number){return serial(async()=>{await native?.mediaSpeed?.(speed);});}
export function mediaStatus(){return native?.mediaStatus?.()??Promise.resolve({position:0,duration:0,playing:false});}
export function closeMedia(){return serial(async()=>{await native?.closeMedia?.();});}
export function startRecording(uri:string){return serial(async()=>{if(!native?.startRecording)throw new Error("New native build required.");await native.startRecording(uri);});}
export function stopRecording(){return serial(async()=>{await native?.stopRecording?.();});}

export const strikeAvailable=typeof native?.strikeNote==="function";
export function strikeNote(note:number,frequency:number,volume:number){return serial(async()=>{if(!native?.strikeNote)throw new Error("New native build required.");await native.strikeNote(note,frequency,volume);});}

// One shared native poll, regardless of how many Reader panels are mounted.
const interruptionListeners=new Set<()=>void>();
let lastEpoch:number|null=null;
let epochTimer:ReturnType<typeof setInterval>|null=null;
let epochPending=false;
let epochGeneration=0;
let appSubscription:ReturnType<typeof AppState.addEventListener>|null=null;
async function pollEpoch(){
 if(epochPending||!native?.audioEpoch||!interruptionListeners.size)return;
 const generation=epochGeneration;epochPending=true;
 try {
   const next=await native.audioEpoch();
   if(generation!==epochGeneration)return;
   const changed=lastEpoch!==null&&next!==lastEpoch;
   lastEpoch=next;
   if(changed)for(const listener of [...interruptionListeners]){try{listener();}catch(e){console.warn("Audio interruption listener failed",e);}}
 }catch{}finally{epochPending=false;}
}
export function subscribeAudioInterruption(callback:()=>void){
 if(!native?.audioEpoch)return ()=>{};
 interruptionListeners.add(callback);
 if(!epochTimer){
   void pollEpoch();epochTimer=setInterval(()=>void pollEpoch(),250);
   appSubscription=AppState.addEventListener("change",state=>{if(state==="active")void pollEpoch();});
 }
 return ()=>{
   interruptionListeners.delete(callback);
   if(!interruptionListeners.size){
     if(epochTimer)clearInterval(epochTimer);epochTimer=null;
     appSubscription?.remove();appSubscription=null;lastEpoch=null;epochGeneration++;
   }
 };
}

export const tunerSensitivityAvailable=typeof native?.setTunerSensitivity==="function"&&typeof native?.tunerLevel==="function";
export function setTunerSensitivity(level:number){return serial(async()=>{await native?.setTunerSensitivity?.(level);});}
export function tunerLevel(){return native?.tunerLevel?.()??Promise.resolve(-100);}

export const noteReleaseAvailable=typeof native?.releaseNote==="function";
export function releaseNote(note:number,volume:number){return serial(async()=>{await native?.releaseNote?.(note,volume);});}
