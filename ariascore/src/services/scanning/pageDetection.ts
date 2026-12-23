import {isValidCrop,type CropPoint,type CropQuad} from "./cropGeometry";

export type GrayImage={width:number;height:number;pixels:Uint8Array};
export type PageDetection={quad:CropQuad;score:number};
export const DETECTION_EDGE=256;
const cross=(a:CropPoint,b:CropPoint,c:CropPoint)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const area=(p:CropPoint[])=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-a.y*b.x;},0))/2;

export function rgbaToGray(bytes:Uint8Array,width:number,height:number,format:string):GrayImage|undefined {
  const r=format.indexOf("R"),g=format.indexOf("G"),b=format.indexOf("B"),channels=format.length;
  if(r<0||g<0||b<0||channels<3||channels>4||width<1||height<1)return;
  const stride=bytes.length/height;
  if(!Number.isInteger(stride)||stride<width*channels)return;
  const pixels=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*stride+x*channels;
    pixels[y*width+x]=(77*bytes[i+r]+150*bytes[i+g]+29*bytes[i+b])>>8;
  }
  return {width,height,pixels};
}
export function rotateGray(image:GrayImage,rotation:number):GrayImage {
  if(rotation===0)return image;
  const {pixels,width:w,height:h}=image;
  const width=rotation===180?w:h,height=rotation===180?h:w,out=new Uint8Array(width*height);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const xx=rotation===90?h-1-y:rotation===180?w-1-x:y;
    const yy=rotation===90?x:rotation===180?h-1-y:w-1-x;
    out[yy*width+xx]=pixels[y*w+x];
  }
  return {width,height,pixels:out};
}
function otsu(pixels:Uint8Array) {
  const hist=new Array<number>(256).fill(0);
  let sum=0;for(const p of pixels){hist[p]++;sum+=p;}
  let count=0,partial=0,best=0,threshold=0;
  for(let i=0;i<256;i++){
    count+=hist[i];partial+=hist[i]*i;
    const rest=pixels.length-count;if(!count||!rest)continue;
    const separation=count*rest*(partial/count-(sum-partial)/rest)**2;
    if(separation>best){best=separation;threshold=i;}
  }
  return threshold;
}
function hull(points:CropPoint[]) {
  const ordered=points.sort((a,b)=>a.x-b.x||a.y-b.y),lower:CropPoint[]=[],upper:CropPoint[]=[];
  for(const p of ordered){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],p)<=0)lower.pop();lower.push(p);}
  for(let i=ordered.length-1;i>=0;i--){const p=ordered[i];while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],p)<=0)upper.pop();upper.push(p);}
  return lower.slice(0,-1).concat(upper.slice(0,-1));
}
function reduceHull(points:CropPoint[]) {
  const q=points.slice();
  while(q.length>4){
    let min=Infinity,index=0;
    for(let i=0;i<q.length;i++){const loss=Math.abs(cross(q[(i+q.length-1)%q.length],q[i],q[(i+1)%q.length]));if(loss<min){min=loss;index=i;}}
    q.splice(index,1);
  }
  return q;
}
// Reject shapes whose outline is not supported by a darker background.
// Sample both sides of every edge, away from corners and printed notation.
function edgeContrast(p:CropPoint[],image:GrayImage) {
  const {width:w,height:h,pixels}=image;
  const sample=(x:number,y:number)=>pixels[Math.round(y)*w+Math.round(x)];
  const offset=Math.max(2,Math.min(w,h)*.018);
  let total=0;
  for(let i=0;i<4;i++){
    const a=p[i],b=p[(i+1)%4],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    const nx=-dy/len*offset,ny=dx/len*offset;
    let sum=0,count=0;
    for(let j=1;j<=7;j++){
      const t=j/8,x=a.x+dx*t,y=a.y+dy*t;
      if(x-nx<0||x-nx>w-1||y-ny<0||y-ny>h-1||x+nx<0||x+nx>w-1||y+ny<0||y+ny>h-1)continue;
      sum+=sample(x+nx,y+ny)-sample(x-nx,y-ny);count++;
    }
    if(count<5||sum/count<10)return 0;
    total+=sum/count;
  }
  return total/4;
}
function candidate(points:CropPoint[],count:number,image:GrayImage):PageDetection|undefined {
  const {width:w,height:h}=image;
  const boundary=hull(points),hullArea=area(boundary);
  if(boundary.length<4||hullArea<w*h*.12||hullArea>w*h*.90||count/hullArea<.48)return;
  const p=reduceHull(boundary),quadArea=area(p);
  if(quadArea/hullArea<.90)return;
  // Refuse clipped edges and near-degenerate quadrilaterals instead of
  // silently removing notation from an uncertain crop.
  if(p.some(q=>q.x<2||q.y<2||q.x>w-3||q.y>h-3))return;
  for(let i=0;i<4;i++){
    const a=p[(i+3)%4],b=p[i],c=p[(i+1)%4],l=Math.hypot(a.x-b.x,a.y-b.y),r=Math.hypot(c.x-b.x,c.y-b.y);
    if(Math.min(l,r)<Math.min(w,h)*.16||Math.abs(((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/(l*r))>.70)return;
  }
  const contrast=edgeContrast(p,image);if(contrast<18)return;
  let start=0;for(let i=1;i<4;i++)if(p[i].x/w+p[i].y/h<p[start].x/w+p[start].y/h)start=i;
  // Add a small margin to avoid clipping the paper edge from downsampling.
  const center={x:p.reduce((s,v)=>s+v.x,0)/4,y:p.reduce((s,v)=>s+v.y,0)/4};
  const quad=Array.from({length:4},(_,i)=>{const v=p[(start+i)%4];return {x:Math.max(0,Math.min(1,(center.x+(v.x-center.x)*1.015)/(w-1))),y:Math.max(0,Math.min(1,(center.y+(v.y-center.y)*1.015)/(h-1)))};}) as CropQuad;
  if(!isValidCrop(quad))return;
  return {quad,score:quadArea/(w*h)*Math.min(contrast/60,1)};
}
/** Bounded bright-paper segmentation: conservative by design. No crop is
 * preferable to an uncertain crop. Input should be a small grayscale image. */
function detectSinglePage(image:GrayImage):PageDetection|undefined {
  const {width:w,height:h,pixels}=image,n=w*h;
  if(w<32||h<32||n>300_000||pixels.length!==n)return;
  const threshold=otsu(pixels);
  const levels=[Math.max(65,threshold+8),Math.max(85,threshold+27),Math.max(55,threshold-12)].filter((t,i,a)=>t<=240&&a.indexOf(t)===i);
  let best:PageDetection|undefined;
  const queue=new Int32Array(n);
  for(const level of levels){
    const seen=new Uint8Array(n);
    for(let s=0;s<n;s++){
      if(seen[s]||pixels[s]<level)continue;
      let head=0,tail=1;queue[0]=s;seen[s]=1;
      while(head<tail){
        const i=queue[head++],x=i%w,y=Math.floor(i/w);
        if(x>0&&!seen[i-1]&&pixels[i-1]>=level){seen[i-1]=1;queue[tail++]=i-1;}
        if(x<w-1&&!seen[i+1]&&pixels[i+1]>=level){seen[i+1]=1;queue[tail++]=i+1;}
        if(y>0&&!seen[i-w]&&pixels[i-w]>=level){seen[i-w]=1;queue[tail++]=i-w;}
        if(y<h-1&&!seen[i+w]&&pixels[i+w]>=level){seen[i+w]=1;queue[tail++]=i+w;}
      }
      if(tail<n*.10||tail>n*.90)continue;
      const minX=new Int16Array(h).fill(w),maxX=new Int16Array(h).fill(-1);
      for(let k=0;k<tail;k++){const i=queue[k],x=i%w,y=Math.floor(i/w);if(x<minX[y])minX[y]=x;if(x>maxX[y])maxX[y]=x;}
      const points:CropPoint[]=[];
      for(let y=0;y<h;y++)if(maxX[y]>=0)points.push({x:minX[y],y},{x:maxX[y],y});
      const found=candidate(points,tail,image);
      if(found&&(!best||centerWeightedScore(found)>centerWeightedScore(best)))best=found;
    }
  }
  return best;
}
function includesCenter(quad:CropQuad) {
  return quad.every((p,i)=>cross(p,quad[(i+1)%4],{x:.5,y:.5})>=0);
}
const centerWeightedScore=(d:PageDetection)=>d.score*(includesCenter(d.quad)?2:1);

type Spine={center:number;slope:number;score:number};
// A book crease is a long near-vertical luminance valley with pale paper on
// BOTH sides. Staff lines and isolated barlines do not span enough of the page.
function findSpine(image:GrayImage):Spine|undefined {
  const {width:w,height:h,pixels}=image;
  const offset=Math.max(4,Math.round(w*.035)),samples=40;
  const rowStep=h/(samples+1);
  let best:Spine|undefined;
  for(let center=Math.round(w*.18);center<w*.82;center+=Math.max(1,Math.round(w/160))){
    for(let tilt=-.20;tilt<=.201;tilt+=.025){
      const slope=tilt*w/h;
      let support=0,total=0,first=-1,last=-1,run=0,maxGap=0;
      for(let j=1;j<=samples;j++){
        const y=Math.round(j*rowStep),x=Math.round(center+slope*(y-h/2));
        if(x-offset-1<0||x+offset+1>=w)continue;
        const row=y*w;
        const middle=Math.min(pixels[row+x-1],pixels[row+x],pixels[row+x+1]);
        const left=(pixels[row+x-offset-1]+pixels[row+x-offset]+pixels[row+x-offset+1])/3;
        const right=(pixels[row+x+offset-1]+pixels[row+x+offset]+pixels[row+x+offset+1])/3;
        const depth=Math.min(left,right)-middle;
        if(left>100&&right>100&&depth>=24){
          if(first<0)first=j;
          if(last>=0)maxGap=Math.max(maxGap,run);
          last=j;run=0;support++;total+=Math.min(depth,100);
        }else if(first>=0)run++;
      }
      if(support<samples*.55||last-first<samples*.60||support/(last-first+1)<.78||maxGap>5||total/support<35)continue;
      const score=total/samples;
      if(!best||score>best.score)best={center,slope,score};
    }
  }
  return best;
}

// Faint folds may be a shallow directional step rather than a dark valley.
// Require a sustained, same-direction transition AND a plausible junction
// with the outer page contour at both ends; do not treat printed lines as folds.
function findSoftSpine(image:GrayImage):Spine|undefined {
  const {width:w,height:h,pixels}=image;
  const samples=48,offset=Math.max(2,Math.round(w*.012));
  const sample=(x:number,y:number)=>pixels[y*w+Math.round(x)];
  let best:Spine|undefined;
  for(let center=Math.round(w*.17);center<w*.83;center+=Math.max(1,Math.round(w/180))){
    if(Math.abs(center-w/2)<w*.045)continue;
    for(let tilt=-.16;tilt<=.161;tilt+=.02){
      const slope=tilt*w/h;
      let positive=0,negative=0,posDepth=0,negDepth=0,first=0,last=0;
      for(let j=1;j<=samples;j++){
        const y=Math.round(j*h/(samples+1)),x=Math.round(center+slope*(y-h/2));
        if(x-offset-1<0||x+offset+1>=w)continue;
        const a=(sample(x-offset-1,y)+sample(x-offset,y)+sample(x-offset+1,y))/3;
        const b=(sample(x+offset-1,y)+sample(x+offset,y)+sample(x+offset+1,y))/3;
        if(Math.min(a,b)<75||Math.abs(a-b)<7)continue;
        if(a>b){positive++;posDepth+=Math.min(a-b,30);}else{negative++;negDepth+=Math.min(b-a,30);}
        if(!first)first=y;last=y;
      }
      const count=Math.max(positive,negative);
      if(count<samples*.49||count<.83*(positive+negative)||last-first<h*.48)continue;
      const mean=(positive>negative?posDepth:negDepth)/count;
      if(mean<9)continue;
      // Score a change in top/bottom paper contour heights across the fold.
      // Look in small columns straddling the line, independently of text.
      const junction=(top:boolean)=>{
        const near=top?first:last;
        const x=Math.round(center+slope*(near-h/2));
        const dx=Math.max(5,Math.round(w*.035));
        const band=Math.round(h*.16);
        const edgeY=(cx:number)=>{
          const from=Math.max(2,near-band),to=Math.min(h-3,near+band);
          let strongest=0,at=-1;
          for(let y=from;y<=to;y++){
            let diff=0;
            for(let k=-2;k<=2;k++){
              const a=sample(cx+k,y-2),b=sample(cx+k,y+2);
              diff+=top?b-a:a-b;
            }
            if(diff>strongest){strongest=diff;at=y;}
          }
          return strongest>=125?at:-1;
        };
        if(x-dx-2<0||x+dx+2>=w)return false;
        const a=edgeY(x-dx),b=edgeY(x+dx);
        return a>=0&&b>=0&&Math.abs(a-b)>=Math.max(2,h*.009)&&Math.abs(a-b)<h*.15;
      };
      if(!junction(true)||!junction(false))continue;
      const score=count*mean/samples;
      if(!best||score>best.score)best={center,slope,score};
    }
  }
  return best;
}

// Spiral bindings interrupt the dark gutter with bright metal loops, and
// the adjacent leaf can be clipped. Require both repeated dark gutter
// evidence and a directional illumination step towards the centred leaf.
// Only used when no complete sheet or conventional fold was found.
function findBinding(image:GrayImage):Spine|undefined {
  const {width:w,height:h,pixels}=image;
  const offset=Math.max(4,Math.round(w*.028)),samples=58;
  let best:Spine|undefined;
  for(let center=Math.round(w*.08);center<w*.92;center+=Math.max(1,Math.round(w/360))){
    if(Math.abs(center-w/2)<w*.065)continue;
    const rightLeaf=center<w/2;
    for(let tilt=-.12;tilt<=.121;tilt+=.02){
      const slope=tilt*w/h;
      let support=0,dark=0,step=0,total=0,first=-1,last=-1;
      for(let j=1;j<=samples;j++){
        const y=Math.round(j*h/(samples+1)),x=Math.round(center+slope*(y-h/2));
        if(x-offset-1<0||x+offset+1>=w)continue;
        const row=y*w;
        const mid=Math.min(pixels[row+x-1],pixels[row+x],pixels[row+x+1]);
        const l=(pixels[row+x-offset-1]+pixels[row+x-offset]+pixels[row+x-offset+1])/3;
        const r=(pixels[row+x+offset-1]+pixels[row+x+offset]+pixels[row+x+offset+1])/3;
        if(Math.min(l,r)<85)continue;
        const depth=Math.min(l,r)-mid,change=rightLeaf?r-l:l-r;
        if(depth>=18)dark++;
        if(change>=16)step++;
        if(depth>=18||change>=16){
          if(first<0)first=j;
          last=j; support++;
          total+=Math.min(65,Math.max(0,depth))+Math.min(35,Math.max(0,change));
        }
      }
      if(support<samples*.50||dark<samples*.20||step<samples*.25||last-first<samples*.52)continue;
      const score=total/samples;
      if(!best||score>best.score)best={center,slope,score};
    }
  }
  return best;
}

/** Detect a single sheet or separate visibly joined leaves at the spine.
 * If the view is centred on the spine itself, leave both pages alone rather
 * than guessing which leaf the musician intended. */
export function detectPage(image:GrayImage):PageDetection|undefined {
  const {width:w,height:h,pixels}=image;
  if(w<32||h<32||w*h>300_000||pixels.length!==w*h)return;
  const whole=detectSinglePage(image);
  const fold=findSpine(image)??findSoftSpine(image);
  const binding=!fold&&!whole?findBinding(image):undefined;
  const spine=fold??binding;
  if(!spine||Math.abs(spine.center-w/2)<w*.045)return whole;
  const left=w/2<spine.center;
  // The real crease has already been verified; mask the adjoining leaf to
  // let the existing four-edge detector validate the remaining three edges.
  const separated=pixels.slice();
  for(let y=0;y<h;y++){
    const x=Math.max(0,Math.min(w,Math.round(spine.center+spine.slope*(y-h/2))));
    if(left)separated.fill(0,y*w+x,y*w+w);
    else separated.fill(0,y*w,y*w+x);
  }
  const leaf=detectSinglePage({width:w,height:h,pixels:separated});
  if(!leaf||!includesCenter(leaf.quad))return whole;
  // Do not mistake a barline within a previously valid single sheet for
  // a spine: look for a quadrilateral whose inner edge tracks the crease.
  const edge=left?[leaf.quad[1],leaf.quad[2]]:[leaf.quad[0],leaf.quad[3]];
  if(edge.some(p=>Math.abs(p.x*w-(spine.center+spine.slope*(p.y*h-h/2)))>w*.045))return whole;
  // A little extra paper is preferable to losing the footer or staff ends
  // on curved bound pages, especially at the lower-resolution live preview.
  if(binding){
    const center={x:leaf.quad.reduce((a,p)=>a+p.x,0)/4,y:leaf.quad.reduce((a,p)=>a+p.y,0)/4};
    const quad=leaf.quad.map(p=>({x:Math.max(0,Math.min(1,center.x+(p.x-center.x)*1.04)),y:Math.max(0,Math.min(1,center.y+(p.y-center.y)*1.04))})) as CropQuad;
    if(isValidCrop(quad))return {...leaf,quad};
  }
  return leaf;
}

export function similarQuads(a:CropQuad,b:CropQuad,tolerance=.04) {
  return a.every((p,i)=>Math.hypot(p.x-b[i].x,p.y-b[i].y)<=tolerance);
}
export function smoothQuad(a:CropQuad,b:CropQuad):CropQuad {
  return a.map((p,i)=>({x:p.x*.35+b[i].x*.65,y:p.y*.35+b[i].y*.65})) as CropQuad;
}

// Keep a confirmed outline through short losses of contrast, but never
// carry it over a different page or use it as still-photo crop coordinates.
export const LIVE_OUTLINE_HOLD_MS=750;
export type LiveOutline={quad:CropQuad;stable:boolean;observed:CropQuad;lastSeen:number};
export function updateLiveOutline(current:LiveOutline|undefined,found:CropQuad|undefined,now:number):LiveOutline|undefined {
  const recent=current&&now-current.lastSeen<LIVE_OUTLINE_HOLD_MS?current:undefined;
  if(!found)return recent?.stable?recent:undefined;
  if(recent&&similarQuads(recent.observed,found)){
    const quad=recent.stable&&similarQuads(recent.quad,found)?smoothQuad(recent.quad,found):found;
    return {quad,stable:true,observed:found,lastSeen:now};
  }
  return {quad:found,stable:false,observed:found,lastSeen:now};
}
