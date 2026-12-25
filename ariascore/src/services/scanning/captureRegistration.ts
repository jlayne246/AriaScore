import {isValidCrop,type CropQuad} from "./cropGeometry";
import type {GrayImage} from "./pageDetection";

export type PreviewEvidence={image:GrayImage;quad:CropQuad};
type Transform={sx:number;sy:number;dx:number;dy:number};
type Sample={x:number;y:number;v:number;gx:number;gy:number;inside:boolean};

function sample(img:GrayImage,x:number,y:number){
  const xx=x*(img.width-1),yy=y*(img.height-1),l=Math.floor(xx),t=Math.floor(yy);
  const r=Math.min(l+1,img.width-1),b=Math.min(t+1,img.height-1),fx=xx-l,fy=yy-t;
  const p=img.pixels,w=img.width;
  return (1-fy)*((1-fx)*p[t*w+l]+fx*p[t*w+r])+fy*((1-fx)*p[b*w+l]+fx*p[b*w+r]);
}
const within=(x:number,y:number,q:CropQuad)=>q.every((p,i)=>{
  const b=q[(i+1)%4];return (b.x-p.x)*(y-p.y)-(b.y-p.y)*(x-p.x)>=0;
});
const map=(p:{x:number;y:number},t:Transform)=>({x:.5+(p.x-.5)*t.sx+t.dx,y:.5+(p.y-.5)*t.sy+t.dy});
const bounds=(x:number,y:number,r:number)=>x>=r&&x<=1-r&&y>=r&&y<=1-r;

function makeSamples(e:PreviewEvidence):Sample[]{
  const samples:Sample[]=[];
  const r=.014;
  // Include the surroundings as well as the page, so flat paper alone
  // cannot be mistaken for a valid registration on a patterned surface.
  for(let j=0;j<32;j++)for(let i=0;i<24;i++){
    const x=.04+.92*(i+.5)/24,y=.04+.92*(j+.5)/32;
    samples.push({x,y,v:sample(e.image,x,y),gx:sample(e.image,x+r,y)-sample(e.image,x-r,y),
      gy:sample(e.image,x,y+r)-sample(e.image,x,y-r),inside:within(x,y,e.quad)});
  }
  return samples;
}
function solveScore(samples:Sample[],still:GrayImage,t:Transform){
  let n=0,a=0,b=0,aa=0,bb=0,ab=0,ga=0,gb=0,gab=0;
  let ia=0,ib=0,iab=0,inside=0;
  const rx=.014*t.sx,ry=.014*t.sy;
  for(const s of samples){
    const p=map(s,t);
    if(!bounds(p.x,p.y,Math.max(rx,ry)))continue;
    const v=sample(still,p.x,p.y);
    const gx=sample(still,p.x+rx,p.y)-sample(still,p.x-rx,p.y);
    const gy=sample(still,p.x,p.y+ry)-sample(still,p.x,p.y-ry);
    n++;a+=s.v;b+=v;aa+=s.v*s.v;bb+=v*v;ab+=s.v*v;
    const u=s.gx*s.gx+s.gy*s.gy,w=gx*gx+gy*gy,c=s.gx*gx+s.gy*gy;
    ga+=u;gb+=w;gab+=c;
    if(s.inside){inside++;ia+=u;ib+=w;iab+=c;}
  }
  if(n<samples.length*.76||ga/n<25||gb/n<25||inside<80)return;
  const va=aa-a*a/n,vb=bb-b*b/n;
  if(va/n<25||vb/n<25)return;
  const luminance=(ab-a*b/n)/Math.sqrt(va*vb);
  const gradient=gab/Math.sqrt(ga*gb);
  const interior=ia/inside>=12&&ib/inside>=12?iab/Math.sqrt(ia*ib):undefined;
  const score=.48*luminance+.42*gradient+.10*(interior??gradient);
  return {t,score,luminance,gradient,interior};
}

// Infer the preview-to-photo field of view from actual pixels, not just
// matching aspect ratios. Reject a different scene, weakly textured page
// or ambiguous match rather than applying an unsafe crop.
export function registerPreviewCrop(e:PreviewEvidence,still:GrayImage):CropQuad|undefined{
  if(!isValidCrop(e.quad)||e.image.width<80||e.image.height<80||still.width<80||still.height<80)return;
  const samples=makeSamples(e);
  const ratio=(e.image.width/e.image.height)/(still.width/still.height);
  const sx=Math.min(1,ratio),sy=Math.min(1,1/ratio);
  const matches:NonNullable<ReturnType<typeof solveScore>>[]=[];
  const test=(t:Transform)=>{
    const result=solveScore(samples,still,t);
    if(result&&Number.isFinite(result.score))matches.push(result);
  };
  for(const scale of [.82,.9,.96,1,1.06,1.14])
    for(let dy=-.09;dy<=.091;dy+=.03)for(let dx=-.09;dx<=.091;dx+=.03)
      test({sx:sx*scale,sy:sy*scale,dx,dy});
  if(!matches.length)return;
  matches.sort((a,b)=>b.score-a.score);
  const coarse=matches[0].t;
  for(const scale of [.97,.985,1,1.015,1.03])
    for(let dy=-.018;dy<=.0181;dy+=.009)for(let dx=-.018;dx<=.0181;dx+=.009)
      test({sx:coarse.sx*scale,sy:coarse.sy*scale,dx:coarse.dx+dx,dy:coarse.dy+dy});
  matches.sort((a,b)=>b.score-a.score);
  const refined=matches[0].t;
  for(const scale of [.988,.994,1,1.006,1.012])
    for(let dy=-.006;dy<=.0061;dy+=.003)for(let dx=-.006;dx<=.0061;dx+=.003)
      test({sx:refined.sx*scale,sy:refined.sy*scale,dx:refined.dx+dx,dy:refined.dy+dy});
  matches.sort((a,b)=>b.score-a.score);
  const best=matches[0];
  // A register based entirely on the desk is not enough when the page
  // itself changed. Require agreement on page texture whenever present.
  if(best.score<.76||best.luminance<.82||best.gradient<.56||(best.interior!==undefined&&best.interior<.4))return;
  const alternative=matches.find(m=>Math.max(Math.abs(m.t.dx-best.t.dx),Math.abs(m.t.dy-best.t.dy),
    Math.abs(m.t.sx-best.t.sx)*.5,Math.abs(m.t.sy-best.t.sy)*.5)>.045);
  if(alternative&&best.score-alternative.score<.035)return;
  const crop=e.quad.map(p=>map(p,best.t)) as CropQuad;
  // Never clamp a cut-off corner into a seemingly good crop.
  return isValidCrop(crop)?crop:undefined;
}
