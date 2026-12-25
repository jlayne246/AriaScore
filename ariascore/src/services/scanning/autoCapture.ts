import type {CropQuad} from "./cropGeometry";
import type {GrayImage} from "./pageDetection";

export type PageSignature=number[];
export type AutoCaptureState={last?:PageSignature;pending?:PageSignature;missed?:number;turnSeen?:boolean;sameFrames?:number;waitingForManualReset?:boolean};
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
  const coarse=out.map((value,i)=>{
    const x=i%12,y=Math.floor(i/12);
    let sum=value*4,weight=4;
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
      if(x+dx>=0&&x+dx<12&&y+dy>=0&&y+dy<16){sum+=out[(y+dy)*12+x+dx];weight++;}
    }
    return sum/weight;
  });
  // Sparse handwriting can change drastically while the coarse ink density
  // barely moves. Rectify a finer analysis grid, normalize local paper,
  // and subtract row-wide ruling/staff lines before summarizing its ink.
  const cols=192,rows=256,gray=new Uint8Array(cols*rows);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)
    gray[y*cols+x]=at(.07+.86*(x+.5)/cols,.07+.86*(y+.5)/rows);
  const ink=new Float32Array(gray.length);
  for(let ty=0;ty<32;ty++)for(let tx=0;tx<24;tx++){
    const patch:number[]=[];
    for(let y=ty*8;y<ty*8+8;y++)for(let x=tx*8;x<tx*8+8;x++)patch.push(gray[y*cols+x]);
    patch.sort((a,b)=>a-b);
    const paper=Math.max(48,patch[54]);
    for(let y=ty*8;y<ty*8+8;y++)for(let x=tx*8;x<tx*8+8;x++){
      const i=y*cols+x;
      ink[i]=Math.max(0,1-gray[i]/paper-.045);
    }
  }
  const detail=new Array<number>(24*32).fill(0);
  for(let y=0;y<rows;y++){
    const row=Array.from(ink.subarray(y*cols,(y+1)*cols)).sort((a,b)=>a-b);
    const ruling=row[Math.floor(cols*.63)];
    for(let x=0;x<cols;x++){
      const value=Math.max(0,ink[y*cols+x]-ruling);
      detail[Math.floor(y/8)*24+Math.floor(x/8)]+=value/64;
    }
  }
  // Slight smoothing prevents a fine pen stroke from changing cell
  // identity merely because it moves through a cell boundary.
  const smooth=detail.map((value,i)=>{
    const x=i%24,y=Math.floor(i/24);let sum=value*4,k=4;
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
      if(x+dx>=0&&x+dx<24&&y+dy>=0&&y+dy<32){sum+=detail[(y+dy)*24+x+dx];k++;}
    }
    return sum/k;
  });
  return [...coarse,...smooth];
}
export function signatureDistance(a:PageSignature,b:PageSignature):number{
  if(a.length!==b.length||!a.length)return Infinity;
  if(a.length===960){a=a.slice(0,192);b=b.slice(0,192);}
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
// Scale-normalized distance is sensitive to changes in *where* a small
// amount of handwriting appears, not just how much ink is on the page.
// Require real detail in BOTH frames; never infer a new blank page from
// small changes in noise alone.
export function detailDistance(a:PageSignature,b:PageSignature):number|undefined {
  if(a.length!==960||b.length!==960)return;
  const aa=a.slice(192),bb=b.slice(192);
  const mean=(xs:number[])=>xs.reduce((s,v)=>s+v,0)/xs.length;
  const ma=mean(aa),mb=mean(bb);
  if(Math.min(ma,mb)<.0022)return;
  // A large lighting/contrast change is not sufficient on its own.
  const x=aa.map(v=>v/ma),y=bb.map(v=>v/mb);
  let best=Infinity;
  for(const dy of [-1.5,-1,-.5,0,.5,1,1.5])for(const dx of [-1.5,-1,-.5,0,.5,1,1.5]){
    let total=0,mass=0;
    for(let j=2;j<30;j++)for(let i=2;i<22;i++){
      const xx=i+dx,yy=j+dy,l=Math.floor(xx),t=Math.floor(yy),fx=xx-l,fy=yy-t;
      const r=Math.min(23,l+1),d=Math.min(31,t+1);
      const v=(1-fy)*((1-fx)*y[t*24+l]+fx*y[t*24+r])+fy*((1-fx)*y[d*24+l]+fx*y[d*24+r]);
      const u=x[j*24+i];total+=Math.abs(v-u);mass+=v+u;
    }
    if(mass>0)best=Math.min(best,total/mass);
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
    return {state:{...state,missed,sameFrames:0,turnSeen:state.turnSeen||missed>=2,pending:missed<2?state.pending:undefined},capture:false};
  }
  if(!state.last)return {state:recordCapture(signature),capture:true};
  const coarse=signatureDistance(state.last,signature),detail=detailDistance(state.last,signature);
  // Even after an observed page movement, never rearm solely because the
  // outline disappears. Require content change to avoid duplicates.
  const changed=(coarse>=NEW_PAGE_DISTANCE&&(detail===undefined||detail>=.12))||
    (detail!==undefined&&detail>=(state.turnSeen?.30:.33));
  if(!changed){
    const sameFrames=Math.min(4,(state.sameFrames??0)+1);
    return {state:{...state,missed:0,sameFrames,turnSeen:state.turnSeen&&sameFrames<4,pending:undefined},capture:false};
  }
  const pendingDetail=state.pending&&detailDistance(state.pending,signature);
  if(state.pending&&signatureDistance(state.pending,signature)<MATCHING_PAGE_DISTANCE&&
     (pendingDetail===undefined||pendingDetail<.30))
    return {state:recordCapture(signature),capture:true};
  return {state:{...state,missed:0,sameFrames:0,pending:signature},capture:false};
}

