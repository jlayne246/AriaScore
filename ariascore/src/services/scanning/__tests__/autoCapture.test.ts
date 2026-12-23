import {emptyAutoCapture,observeAutoCapture,pageSignature,recordCapture,signatureDistance} from "../autoCapture";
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
