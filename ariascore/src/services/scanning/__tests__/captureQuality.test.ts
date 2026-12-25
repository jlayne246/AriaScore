import {registerPreviewCrop} from '../captureRegistration';
import type {CropQuad} from '../cropGeometry';
import type {GrayImage} from '../pageDetection';
import {assessFocus,observeFocus,emptyFocusState} from '../captureQuality';
const q:CropQuad=[{x:.24,y:.16},{x:.84,y:.17},{x:.82,y:.82},{x:.23,y:.81}];
function synth(x:number,y:number,other=false){
 const inPage=x>.24&&x<.83&&y>.16&&y<.82, adjacent=x<.24&&y>.16&&y<.82;
 if(inPage||adjacent){
   let ink=false;
   for(let k=0;k<11;k++){const yy=.22+k*.046+(other?.012:0);
     if(x>.30&&x<.77&&Math.abs(y-yy-.005*Math.sin(x*95+k))<.003&&Math.sin(x*183+k*8)>-.2)ink=true;
   }
   return ink?54:215;
 }
 return 100+65*Math.sin(x*36+y*22)+30*Math.cos(y*75-x*51);
}
function image(w:number,h:number,transform={sx:1,sy:1,dx:0,dy:0},other=false){
 const pixels=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const xx=.5+(x/(w-1)-.5-transform.dx)/transform.sx,yy=.5+(y/(h-1)-.5-transform.dy)/transform.sy;
  pixels[y*w+x]=Math.round(Math.max(0,Math.min(255,synth(xx,yy,other))));
 }
 return {width:w,height:h,pixels};
}
const preview=image(288,384), t={sx:.9,sy:.9,dx:.035,dy:-.025}, still=image(480,640,t);
test("registers a preview outline on a still with different framing",()=>{
 const crop=registerPreviewCrop({image:preview,quad:q},still);
 expect(crop).toBeDefined();
 crop!.forEach((p,i)=>{
   expect(Math.abs(p.x-(.5+(q[i].x-.5)*t.sx+t.dx))).toBeLessThan(.01);
   expect(Math.abs(p.y-(.5+(q[i].y-.5)*t.sy+t.dy))).toBeLessThan(.01);
 });
});
test("rejects a different page even on the same patterned surface",()=>{
 expect(registerPreviewCrop({image:preview,quad:q},image(480,640,t,true))).toBeUndefined();
});
function blur(i:GrayImage,n:number){let p=i.pixels;const w=i.width,h=i.height;for(let k=0;k<n;k++){const b=new Uint8Array(p.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let sum=0,c=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&xx<w&&yy>=0&&yy<h){sum+=p[yy*w+xx];c++;}}b[y*w+x]=sum/c;}p=b;}return {...i,pixels:p};}
test("distinguishes sharp ink from softened edges",()=>{
 expect(assessFocus(preview,q)).toBe("sharp");
 expect(assessFocus(blur(preview,2),q)).toBe("soft");
 expect(assessFocus(blur(preview,5),q)).toBe("soft");
});
test("requires fresh sharp observations after a soft frame",()=>{
 let state=emptyFocusState();
 state=observeFocus(state,true,"sharp",0).state;
 expect(observeFocus(state,true,"sharp",180).ready).toBe(false);
 state=observeFocus(state,true,"soft",400).state;
 state=observeFocus(state,true,"sharp",600).state;
 expect(observeFocus(state,true,"sharp",850).ready).toBe(false);
 expect(observeFocus(state,true,"sharp",960).ready).toBe(true);
 expect(observeFocus(state,false,"sharp",1000).ready).toBe(false);
});
test("allows low-detail pages after a longer stable interval",()=>{
 expect(assessFocus({...preview,pixels:new Uint8Array(preview.pixels.length).fill(180)},q)).toBe("unknown");
 let state=observeFocus(emptyFocusState(),true,"unknown",0).state;
 state=observeFocus(state,true,"unknown",330).state;
 expect(observeFocus(state,true,"unknown",660).ready).toBe(true);
 expect(observeFocus(state,true,"sharp",660).ready).toBe(false);
});
