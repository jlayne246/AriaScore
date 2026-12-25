import {emptyAutoCapture,observeAutoCapture,pageSignature,recordCapture,signatureDistance,detailDistance} from "../autoCapture";
import type {CropQuad} from "../cropGeometry";

const a=Array.from({length:192},(_,i)=>i<96?.27:.03);
const b=Array.from({length:192},(_,i)=>i>=96?.28:.03);
test("captures at the first fresh stable observation and only once",()=>{
  const start=observeAutoCapture(emptyAutoCapture(),false,a);
  expect(start.capture).toBe(false);
  const first=observeAutoCapture(start.state,true,a);
  expect(first.capture).toBe(true);
  expect(observeAutoCapture(first.state,true,a).capture).toBe(false);
  const missed=observeAutoCapture(first.state,false);
  expect(observeAutoCapture(missed.state,true,a).capture).toBe(false);
});
test("requires a second fresh matching observation after a page turn",()=>{
  const captured=recordCapture(a);
  const tentative=observeAutoCapture(captured,true,b);
  expect(tentative.capture).toBe(false);
  const missed=observeAutoCapture(tentative.state,false);
  expect(observeAutoCapture(missed.state,true,b).capture).toBe(true);
  const lost=observeAutoCapture(missed.state,false);
  expect(observeAutoCapture(lost.state,true,b).capture).toBe(false);
  const next=observeAutoCapture(tentative.state,true,b);
  expect(next.capture).toBe(true);
  expect(observeAutoCapture(next.state,true,b).capture).toBe(false);
});
test("a manual shot without recognized content prevents accidental auto repeats",()=>{
  const state=recordCapture();
  expect(observeAutoCapture(state,true,a).capture).toBe(false);
  expect(observeAutoCapture(emptyAutoCapture(),true,a).capture).toBe(true);
});
test("page signatures tolerate broad lighting changes and distinguish printed content",()=>{
  const width=192,height=256;
  const q:CropQuad=[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}];
  function sample(page:number,shadow:boolean,crop=q){
    const pixels=new Uint8Array(width*height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const ink=x>30&&x<162&&(page===0?(y%14<3&&y<150):(y%14<3&&y>105));
      const paper=shadow&&x<100?116:220;
      pixels[y*width+x]=ink?paper*.2:paper;
    }
    return pageSignature({width,height,pixels},crop);
  }
  const first=sample(0,false);
  expect(signatureDistance(first,sample(0,true))).toBeLessThan(.025);
  const shifted=q.map(p=>({...p,y:p.y+.02})) as CropQuad;
  expect(signatureDistance(first,sample(0,false,shifted))).toBeLessThan(.045);
  expect(signatureDistance(first,sample(1,false))).toBeGreaterThan(.045);
});


test("re-arms for moderately different low-contrast score signatures",()=>{
  const last=Array.from({length:192},()=>.1);
  const next=Array.from({length:192},()=>.14);
  expect(signatureDistance(last,next)).toBeGreaterThan(.034);
  expect(signatureDistance(last,next)).toBeLessThan(.045);
  const first=observeAutoCapture(recordCapture(last),true,next);
  expect(first.capture).toBe(false);
  const second=observeAutoCapture(first.state,true,next);
  expect(second.capture).toBe(true);
  expect(observeAutoCapture(second.state,true,next).capture).toBe(false);
});
test("does not re-capture the old page after repeated outline loss",()=>{
  let state=recordCapture(a);
  for(let i=0;i<5;i++)state=observeAutoCapture(state,false).state;
  for(let i=0;i<5;i++){
    const same=observeAutoCapture(state,true,a);
    expect(same.capture).toBe(false);
    state=same.state;
  }
});


function notebook(page:number,shadow=false,shift=0){
  const width=282,height=384;
  const pixels=new Uint8Array(width*height);
  const quad:CropQuad=[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.9}];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const paper=shadow&&x<width*.42?125:210;
    const ruled=y%17===0;
    let ink=false;
    for(let line=0;line<8;line++){
      const y0=74+line*28+(page?line%3*4:0);
      const left=45+(page?(line%3)*31:line%2*16),right=left+100+(page?line%2*30:line%3*16);
      if(x>left&&x<right){
        const yy=y0+Math.round(3*Math.sin(x*.25+line*2+page*3));
        if(Math.abs(y-yy)<=1&&(x+line*7+page*8)%14<8)ink=true;
      }
    }
    pixels[y*width+x]=Math.round(paper*(ink?.38:ruled?.88:1));
  }
  return pageSignature({width,height,pixels},quad.map(p=>({x:p.x+shift,y:p.y+shift})) as CropQuad);
}
test("recognizes different handwriting on similarly ruled pages at low ink density",()=>{
  const first=notebook(0),next=notebook(1);
  expect(signatureDistance(first,next)).toBeLessThan(.02);
  expect(detailDistance(first,next)!).toBeGreaterThan(.33);
  const candidate=observeAutoCapture(recordCapture(first),true,next);
  expect(candidate.capture).toBe(false);
  expect(observeAutoCapture(candidate.state,true,next).capture).toBe(true);
});
test("does not rearm for the same notebook page under shadow and crop movement",()=>{
  const first=notebook(0);
  for(const shifted of [0,.01,.02,.03,.04]){
    const variant=notebook(0,true,shifted);
    let state=recordCapture(first);
    state=observeAutoCapture(state,false).state;
    state=observeAutoCapture(state,false).state;
    const a=observeAutoCapture(state,true,variant);
    expect(a.capture).toBe(false);
    expect(observeAutoCapture(a.state,true,variant).capture).toBe(false);
  }
});
test("several successive notebook turns capture once each without leaving the camera",()=>{
  let state=recordCapture(notebook(0));
  for(const page of [1,0,1]){
    state=observeAutoCapture(state,false).state;
    state=observeAutoCapture(state,false).state;
    const next=notebook(page),candidate=observeAutoCapture(state,true,next);
    expect(candidate.capture).toBe(false);
    const accepted=observeAutoCapture(candidate.state,true,next);
    expect(accepted.capture).toBe(true);
    expect(observeAutoCapture(accepted.state,true,next).capture).toBe(false);
    state=accepted.state;
  }
});
