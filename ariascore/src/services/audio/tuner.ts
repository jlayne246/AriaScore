import {noteFrequency,noteName} from "./pitch";
export function pitchReading(frequency:number,a4=440){
  if(!Number.isFinite(frequency)||frequency<=0||!Number.isFinite(a4)||a4<=0)return null;
  const midi=Math.round(69+12*Math.log2(frequency/a4));
  const target=noteFrequency(midi,a4);
  return {midi,name:noteName(midi),target,cents:1200*Math.log2(frequency/target)};
}
