import {noteFrequency,noteName} from "./pitch";
export function pitchReading(frequency:number,a4=440){
  if(!Number.isFinite(frequency)||frequency<=0||!Number.isFinite(a4)||a4<=0)return null;
  const midi=Math.round(69+12*Math.log2(frequency/a4));
  const target=noteFrequency(midi,a4);
  return {midi,name:noteName(midi),target,cents:1200*Math.log2(frequency/target)};
}

// Confirm large jumps before displaying them; smooth in log-frequency space.
export function createPitchStabilizer(){
 let stable=0,pending=0,count=0,lastValid=0;
 const cents=(a:number,b:number)=>1200*Math.log2(a/b);
 const reset=()=>{stable=0;pending=0;count=0;lastValid=0;};
 return {reset,update(value:number,now:number):number{
  if(!Number.isFinite(value)||value<=0){
   pending=0;count=0;
   if(now-lastValid>180)reset();
   return stable;
  }
  lastValid=now;
  if(!stable){stable=value;return stable;}
  const delta=cents(value,stable);
  if(Math.abs(delta)<=45){
   pending=0;count=0;
   const alpha=Math.abs(delta)>12?0.55:0.30;
   stable*=Math.pow(2,alpha*delta/1200);
   return stable;
  }
  if(pending&&Math.abs(cents(value,pending))<=45){
   count++;pending=Math.sqrt(pending*value);
  }else{pending=value;count=1;}
  const octaveLike=Math.abs(delta)>=1100&&Math.abs(delta-1200*Math.round(delta/1200))<85;
  if(count>=(octaveLike?4:2)){stable=pending;pending=0;count=0;}
  return stable;
 }};
}
