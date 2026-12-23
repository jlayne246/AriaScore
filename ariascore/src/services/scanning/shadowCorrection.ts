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
function closePaper(gray:Uint8Array,w:number,h:number,r:number){
  const maxX=extrema(gray,w,h,r,true,true);
  const maxXY=extrema(maxX,w,h,r,false,true);
  const minX=extrema(maxXY,w,h,r,true,false);
  return extrema(minX,w,h,r,false,false);
}
export const SHADOW_ANALYSIS_EDGE=480;
export const PAPER_MIN_LEVEL=.24;
export const PAPER_TARGET_LEVEL=.96;
export function estimatePaperBackground(gray:Uint8Array,width:number,height:number):Uint8Array {
  if(width<1||height<1||gray.length!==width*height)throw new Error("Invalid illumination sample.");
  const short=Math.min(width,height);
  const radius=Math.max(2,Math.round(short*.025));
  const close=(r:number)=>closePaper(gray,width,height,r);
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
// The broader background estimate can bridge a narrow phone-shadow band
// and overestimate paper brightness there. Recover the local illumination
// only where several nearby source pixels corroborate a lower paper level.
// Keep the broad map for isolated dark ink, such as dense chords.
export function estimateBlackWhiteBackground(gray:Uint8Array,w:number,h:number):Uint8Array{
  const broad=estimatePaperBackground(gray,w,h);
  const short=Math.min(w,h);
  const local=closePaper(gray,w,h,Math.max(2,Math.round(short*.014)));
  const radius=Math.max(2,Math.round(short*.022));
  const stride=w+1,integral=new Uint32Array(stride*(h+1));
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
      const i=y*w+x,level=local[i];
      // A narrow/medium shadow may lower the map but a nearly black
      // printed note is not a plausible paper estimate.
      const supported=level>=Math.max(30,broad[i]*.48)&&
        level<=broad[i]-4&&gray[i]>=level-8&&gray[i]<=level+8;
      row+=supported?1:0;
      integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;
    }
  }
  const adjusted=new Uint8Array(broad.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    const l=Math.max(0,x-radius),r=Math.min(w,x+radius+1);
    const t=Math.max(0,y-radius),b=Math.min(h,y+radius+1);
    const support=(integral[b*stride+r]-integral[t*stride+r]-integral[b*stride+l]+integral[t*stride+l])/((r-l)*(b-t));
    const confidence=Math.max(0,Math.min(1,(support-.16)/.37));
    const safeLocal=Math.max(local[i],broad[i]*.48,30);
    adjusted[i]=Math.round(broad[i]-Math.max(0,broad[i]-safeLocal)*confidence);
  }
  // Light edge-aware smoothing of the correction only, guided by the
  // fine map. Avoid creating a rectilinear plateau or leaking across a
  // genuine sharp shadow boundary.
  const correction=new Float32Array(adjusted.length);
  for(let i=0;i<correction.length;i++)correction[i]=broad[i]-adjusted[i];
  const smooth=(input:Float32Array,horizontal:boolean)=>{
    const output=new Float32Array(input.length);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      let sum=0,weight=0;
      for(let d=-2;d<=2;d++){
        const xx=horizontal?x+d:x,yy=horizontal?y:y+d;
        if(xx<0||xx>=w||yy<0||yy>=h)continue;
        const j=yy*w+xx;
        const k=Math.max(0,1-Math.abs(local[i]-local[j])/24)/(1+d*d);
        sum+=input[j]*k;weight+=k;
      }
      output[i]=sum/weight;
    }
    return output;
  };
  const smoothed=smooth(smooth(correction,true),false);
  const result=new Uint8Array(adjusted.length);
  for(let i=0;i<result.length;i++)result[i]=Math.max(30,Math.round(broad[i]-smoothed[i]));
  return result;
}
export const BW_MIN_PAPER_LEVEL=.18;
// The white point is deliberately fixed: the slider controls the ink
// curve, not shadow removal or the amount of paper whitening.
export const BW_WHITE_POINT=.84;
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
  const cleanedPaper=Math.min(1,luma/Math.max(paper,BW_MIN_PAPER_LEVEL)/BW_WHITE_POINT);
  const black=.10+.36*t;
  return Math.pow(Math.max(0,Math.min(1,(cleanedPaper-black)/(1-black))),1+1.6*t);
}

