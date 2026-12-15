export const noteNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"] as const;
export function noteFrequency(midi:number,a4=440) { return a4*Math.pow(2,(midi-69)/12); }
export function noteName(midi:number) { return noteNames[((midi%12)+12)%12]+(Math.floor(midi/12)-1); }
export function octaveKeys(octave:number) {
  const start=(octave+1)*12;
  return {white:[0,2,4,5,7,9,11].map(n=>start+n),black:[{offset:1,after:0},{offset:3,after:1},{offset:6,after:3},{offset:8,after:4},{offset:10,after:5}].map(k=>({midi:start+k.offset,after:k.after}))};
}

// Coordinates are relative to the keyboard surface, including scroll offset.
export function keyboardNoteAt(x:number,y:number,width:number,height:number):number|null{
 if(!Number.isFinite(x)||!Number.isFinite(y)||width<=0||height<=0||x<0||y<0||x>=49*width||y>=height)return null;
 const octave=Math.min(6,Math.floor(x/(7*width)));
 if(y<height*0.62){
   for(let o=Math.max(0,octave-1);o<=Math.min(6,octave+1);o++){
     for(const key of octaveKeys(o).black){
       const center=(7*o+key.after+1)*width;
       if(Math.abs(x-center)<=width*0.29)return key.midi;
     }
   }
 }
 const index=Math.floor(x/width);
 return octaveKeys(Math.floor(index/7)).white[index%7];
}
export function keyboardNoteChanges(previous:ReadonlySet<number>,next:ReadonlySet<number>){
 return {off:[...previous].filter(n=>!next.has(n)),on:[...next].filter(n=>!previous.has(n))};
}
