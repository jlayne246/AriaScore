// Estimate paper illumination at a bounded analysis resolution. A morphological
// closing (local maximum then minimum) fills in narrow ink strokes but preserves
// broad changes in illumination, including a relatively sharp shadow boundary.
function extrema(input:Uint8Array,w:number,h:number,r:number,horizontal:boolean,maximum:boolean){
  const output=new Uint8Array(input.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let v=maximum?0:255;
    const center=horizontal?x:y,limit=horizontal?w:h;
    for(let t=Math.max(0,center-r);t<=Math.min(limit-1,center+r);t++){
      const value=input[horizontal?y*w+t:t*w+x];
      v=maximum?Math.max(v,value):Math.min(v,value);
    }
    output[y*w+x]=v;
  }
  return output;
}
export const SHADOW_ANALYSIS_EDGE=320;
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
export function normalizePaperLuma(luma:number,paper:number){
  return Math.min(1,Math.max(luma,luma/Math.max(paper,PAPER_MIN_LEVEL)*PAPER_TARGET_LEVEL));
}
