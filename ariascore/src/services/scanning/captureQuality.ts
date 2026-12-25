import type {CropQuad} from "./cropGeometry";
import type {GrayImage} from "./pageDetection";
export type CaptureFocus="sharp"|"soft"|"unknown";
export type FocusState={since?:number;frames:number;quality?:CaptureFocus};
export const emptyFocusState=():FocusState=>({frames:0});

// Use edge acutance rather than global variance: blank paper, sparse
// handwriting and lighting differences need not mean an unfocused lens.
export function assessFocus(img:GrayImage,quad?:CropQuad):CaptureFocus{
  if(!quad||img.width<96||img.height<96)return "unknown";
  const {width:w,height:h,pixels:p}=img;
  const inside=(x:number,y:number)=>quad.every((a,i)=>{
    const b=quad[(i+1)%4],dx=b.x-a.x,dy=b.y-a.y;
    return dx*(y-a.y)-dy*(x-a.x)>.025*Math.hypot(dx,dy);
  });
  let fine=0,gradient=0,edges=0,total=0;
  for(let y=3;y<h-3;y+=1)for(let x=3;x<w-3;x+=1){
    if(!inside(x/(w-1),y/(h-1)))continue;
    total++;
    const i=y*w+x,c=p[i];
    const gx=Math.abs(p[i-1]-p[i+1]),gy=Math.abs(p[i-w]-p[i+w]);
    const lapX=Math.abs(p[i-1]+p[i+1]-2*c),lapY=Math.abs(p[i-w]+p[i+w]-2*c);
    if(gx+gy+lapX+lapY<16)continue;
    gradient+=gx+gy;fine+=lapX+lapY;edges++;
  }
  if(edges<Math.max(45,total*.003)||gradient<edges*3)return "unknown";
  return fine/gradient<.52?"soft":"sharp";
}

// Wait for fresh, stable observations after movement; do not let a held
// outline or a soft frame advance the autofocus settling timer.
export function observeFocus(state:FocusState,stable:boolean,focus:CaptureFocus,now:number){
  if(!stable||focus==="soft")return {state:emptyFocusState(),ready:false};
  const same=state.quality===focus;
  const next={since:same?(state.since??now):now,frames:same?state.frames+1:1,quality:focus};
  // When ink is too sparse to measure focus, allow capture after a
  // longer stable period rather than permanently locking the shutter.
  const duration=focus==="unknown"?650:350,frames=focus==="unknown"?3:2;
  return {state:next,ready:next.frames>=frames&&now-next.since>=duration};
}
