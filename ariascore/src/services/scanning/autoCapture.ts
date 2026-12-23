import type {CropQuad} from "./cropGeometry";
import type {GrayImage} from "./pageDetection";

export type PageSignature=number[];
export type AutoCaptureState={last?:PageSignature;pending?:PageSignature;missed?:number;waitingForManualReset?:boolean};
export const emptyAutoCapture=():AutoCaptureState=>({});

// Compare local ink density in a coarse, page-relative grid. Normalizing
// each patch against its brighter pixels makes a shadow or exposure
// adjustment less likely to be mistaken for a page turn.
export function pageSignature(image:GrayImage,quad:CropQuad):PageSignature {
  const {width,height,pixels}=image;
  const at=(u:number,v:number)=>{
    const x=(1-v)*((1-u)*quad[0].x+u*quad[1].x)+v*((1-u)*quad[3].x+u*quad[2].x);
    const y=(1-v)*((1-u)*quad[0].y+u*quad[1].y)+v*((1-u)*quad[3].y+u*quad[2].y);
    return pixels[Math.max(0,Math.min(height-1,Math.round(y*(height-1))))*width+
      Math.max(0,Math.min(width-1,Math.round(x*(width-1))))];
  };
  const out:PageSignature=[];
  for(let ty=0;ty<16;ty++)for(let tx=0;tx<12;tx++){
    const patch:number[]=[];
    for(let j=0;j<12;j++)for(let i=0;i<12;i++)
      patch.push(at(.07+.86*(tx+(i+.5)/12)/12,.07+.86*(ty+(j+.5)/12)/16));
    patch.sort((a,b)=>a-b);
    const paper=Math.max(48,patch[122]);
    out.push(patch.reduce((total,v)=>total+Math.max(0,1-v/paper),0)/patch.length);
  }
  // Smooth adjacent cells to reduce sensitivity to subpixel outline jitter
  // and to the exact position of a thin staff line in the sampling grid.
  return out.map((value,i)=>{
    const x=i%12,y=Math.floor(i/12);
    let sum=value*4,weight=4;
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
      if(x+dx>=0&&x+dx<12&&y+dy>=0&&y+dy<16){sum+=out[(y+dy)*12+x+dx];weight++;}
    }
    return sum/weight;
  });
}
export function signatureDistance(a:PageSignature,b:PageSignature):number{
  if(a.length!==b.length||!a.length)return Infinity;
  let best=a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
  if(a.length!==192)return best;
  // Allow a small registration error (one grid cell) rather than treating
  // camera drift or a slightly different crop as a different score page.
  for(const dy of [-1,-.5,0,.5,1])for(const dx of [-1,-.5,0,.5,1]){
    if(!dx&&!dy)continue;
    let total=0,count=0;
    for(let y=1;y<15;y++)for(let x=1;x<11;x++){
      const xx=x+dx,yy=y+dy,l=Math.floor(xx),t=Math.floor(yy),fx=xx-l,fy=yy-t;
      const r=Math.min(11,l+1),d=Math.min(15,t+1);
      const v=(1-fy)*((1-fx)*b[t*12+l]+fx*b[t*12+r])+fy*((1-fx)*b[d*12+l]+fx*b[d*12+r]);
      total+=Math.abs(a[y*12+x]-v);count++;
    }
    best=Math.min(best,total/count);
  }
  return best;
}
export function recordCapture(signature?:PageSignature):AutoCaptureState{
  return signature?{last:signature}:{waitingForManualReset:true};
}

// Preview detail is much softer than the final photo. A coarse-grid
// distance of .045 can reject distinct score pages with similar staff layouts.
// Keep two fresh matching observations, but tolerate one briefly lost outline.
const NEW_PAGE_DISTANCE=.034;
const MATCHING_PAGE_DISTANCE=.032;
export function observeAutoCapture(state:AutoCaptureState,stable:boolean,signature?:PageSignature):{state:AutoCaptureState;capture:boolean}{
  if(state.waitingForManualReset)return {state,capture:false};
  if(!stable||!signature){
    const missed=Math.min(2,(state.missed??0)+1);
    return {state:{...state,missed,pending:missed<2?state.pending:undefined},capture:false};
  }
  if(!state.last)return {state:recordCapture(signature),capture:true};
  if(signatureDistance(state.last,signature)<NEW_PAGE_DISTANCE)
    return {state:{...state,missed:0,pending:undefined},capture:false};
  if(state.pending&&signatureDistance(state.pending,signature)<MATCHING_PAGE_DISTANCE)
    return {state:recordCapture(signature),capture:true};
  return {state:{...state,missed:0,pending:signature},capture:false};
}
