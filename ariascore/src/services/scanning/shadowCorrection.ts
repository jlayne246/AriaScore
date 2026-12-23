// Estimate paper illumination at a bounded analysis resolution. A morphological
// closing (local maximum then minimum) fills in narrow ink strokes but preserves
// broad changes in illumination, including a relatively sharp shadow boundary.
function extrema(input:Uint8Array,w:number,h:number,r:number,horizontal:boolean,maximum:boolean){
  const output=new Uint8Array(input.length);
  const lines=horizontal?h:w,length=horizontal?w:h,deque=new Int32Array(length);
  const index=(line:number,position:number)=>horizontal?line*w+position:position*w+line;
  for(let line=0;line<lines;line++){
    let head=0,tail=0,next=0;
    for(let center=0;center<length;center++){
      const end=Math.min(length-1,center+r);
      while(next<=end){
        const value=input[index(line,next)];
        while(tail>head&&(maximum?input[index(line,deque[tail-1])]<=value:input[index(line,deque[tail-1])]>=value))tail--;
        deque[tail++]=next++;
      }
      while(tail>head&&deque[head]<center-r)head++;
      output[index(line,center)]=input[index(line,deque[head])];
    }
  }
  return output;
}
export const SHADOW_ANALYSIS_EDGE=480;
export const PAPER_MIN_LEVEL=.24;
export const PAPER_TARGET_LEVEL=.96;
export function estimatePaperBackground(gray:Uint8Array,width:number,height:number):Uint8Array {
  if(width<1||height<1||gray.length!==width*height)throw new Error("Invalid illumination sample.");
  const radius=Math.max(2,Math.round(Math.min(width,height)*.025));
  const maxX=extrema(gray,width,height,radius,true,true);
  const maxXY=extrema(maxX,width,height,radius,false,true);
  const minX=extrema(maxXY,width,height,radius,true,false);
  return extrema(minX,width,height,radius,false,false);
}
// Same normalization as the shader. Bound the gain to avoid amplifying
// noise in severely underexposed photos, and never darken a light pixel.
export function normalizePaperLuma(luma:number,paper:number,strength=1){
  const corrected=Math.min(1,Math.max(luma,luma/Math.max(paper,PAPER_MIN_LEVEL)*PAPER_TARGET_LEVEL));
  return luma+(corrected-luma)*Math.max(0,Math.min(1,strength));
}
