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
  const short=Math.min(width,height);
  const radius=Math.max(2,Math.round(short*.025));
  const close=(r:number)=>{
    const maxX=extrema(gray,width,height,r,true,true);
    const maxXY=extrema(maxX,width,height,r,false,true);
    const minX=extrema(maxXY,width,height,r,true,false);
    return extrema(minX,width,height,r,false,false);
  };
  const fine=close(radius);
  // Staff systems and dense chords can depress the small-window estimate.
  // A second, broader estimate fills those isolated low patches, while a
  // genuinely broad device shadow remains in both estimates.
  const broad=close(Math.max(radius+1,Math.round(short*.05)));
  for(let i=0;i<fine.length;i++)fine[i]=Math.max(fine[i],broad[i]);
  // Rectangular morphological windows form plateaus in gradual lighting.
  // Smooth those plateaus, but do not average across a real hard shadow.
  const smoothRadius=Math.max(2,Math.round(short*.035));
  const spatial=Array.from({length:smoothRadius+1},(_,i)=>
    Math.exp(-.5*(i/Math.max(1,smoothRadius*.6))**2));
  const range=Array.from({length:256},(_,i)=>i>=48?0:(1-i/48)**2);
  const smooth=(input:Uint8Array,horizontal:boolean)=>{
    const output=new Uint8Array(input.length);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=y*width+x,center=input[i];
      let sum=0,weight=0;
      const pos=horizontal?x:y,limit=horizontal?width:height;
      for(let t=Math.max(0,pos-smoothRadius);t<=Math.min(limit-1,pos+smoothRadius);t++){
        const v=input[horizontal?y*width+t:t*width+x];
        const k=spatial[Math.abs(t-pos)]*range[Math.abs(v-center)];
        sum+=k*v;weight+=k;
      }
      output[i]=Math.round(sum/weight);
    }
    return output;
  };
  return smooth(smooth(fine,true),false);
}
// Same normalization as the shader. Bound the gain to avoid amplifying
// noise in severely underexposed photos, and never darken a light pixel.
export function normalizePaperLuma(luma:number,paper:number,strength=1){
  const corrected=Math.min(1,Math.max(luma,luma/Math.max(paper,PAPER_MIN_LEVEL)*PAPER_TARGET_LEVEL));
  return luma+(corrected-luma)*Math.max(0,Math.min(1,strength));
}

// Relative ink darkness is more useful than absolute luminance on a
// shadowed score. A soft white point and toe retain anti-aliased edges
// rather than abruptly thresholding small notes and thin staff lines.
// Keep in sync with the black-white branch in scanShadowShader.
export function normalizeBlackWhiteLuma(luma:number,paper:number,strength:number){
  const t=Number.isFinite(strength)?Math.max(0,Math.min(1,strength)):1;
  const relative=luma/Math.max(paper,PAPER_MIN_LEVEL);
  const black=.10+.25*t,white=1-.23*t;
  const clean=Math.pow(Math.max(0,Math.min(1,(relative-black)/(white-black))),1+1.6*t);
  return luma+(clean-luma)*Math.min(1,t*4);
}
