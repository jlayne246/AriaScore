import {edgeCleanupMask,estimatePageCurve,estimatePageMesh} from "../pageFinishing";
const w=440,h=640;
function fixture(bow=0,linear=0,edge=false){
  const a=new Uint8Array(w*h);
  for(let x=0;x<w;x++){
    const t=x/(w-1)-.5,shift=Math.round(h*(bow*t*t+linear*t));
    for(let y=0;y<h;y++){
      a[y*w+x]=221-Math.round(45*x/w);
      if(edge&&(x<4||y<2||(y>h-15&&x<Math.min(12,(y-h+15)*.8))))a[y*w+x]=24;
      if(x>24&&x<w-24)for(let k=0;k<8;k++)for(let line=0;line<5;line++)
        if(y===45+k*70+line*(k%3+5)+shift)a[y*w+x]=36;
    }
  }
  return a;
}
test("removes narrow supported border remnants without cropping or changing printed content",()=>{
  const mask=edgeCleanupMask(fixture(0,0,true),w,h);
  expect(mask.length).toBe(w*h);
  expect(mask[200*w+1]).toBe(255);
  expect(mask[200*w+8]).toBe(0);
  expect(mask[45*w+50]).toBe(0);
  expect(mask[1*w+200]).toBe(255);
});
test("preserves clean margins, isolated edge marks and large ambiguous dark regions",()=>{
  const a=fixture();
  expect(edgeCleanupMask(a,w,h).some(Boolean)).toBe(false);
  for(let y=200;y<204;y++)for(let x=0;x<3;x++)a[y*w+x]=20;
  for(let y=320;y<440;y++)for(let x=0;x<30;x++)a[y*w+x]=20;
  const mask=edgeCleanupMask(a,w,h);
  expect(mask[201*w+1]).toBe(0);
  expect(mask[350*w+1]).toBe(0);
});
test("fits a bounded bow in either direction across multiple stroke regions",()=>{
  for(const bow of [.055,-.055]){
    const curve=estimatePageCurve(fixture(bow),w,h);
    expect(curve).toBeDefined();
    expect(Math.abs(curve!.bow-bow)).toBeLessThan(.015);
    expect(Math.abs(curve!.linear)).toBeLessThan(.01);
  }
});
test("does not warp flat, tilted or featureless pages",()=>{
  expect(estimatePageCurve(fixture(),w,h)).toBeUndefined();
  expect(estimatePageCurve(fixture(0,.02),w,h)).toBeUndefined();
  expect(estimatePageCurve(new Uint8Array(w*h).fill(120),w,h)).toBeUndefined();
});


test("cleans a sustained wide background edge but preserves handwritten margin marks",()=>{
  const a=fixture();
  for(let y=0;y<h;y++)for(let x=w-20-Math.floor(y/160);x<w;x++)a[y*w+x]=12;
  for(let x=200;x<w;x++)for(let y=0;y<20+Math.floor((x-200)/40);y++)a[y*w+x]=12;
  const mask=edgeCleanupMask(a,w,h);
  expect(mask[300*w+w-15]).toBe(255);
  expect(mask[8*w+300]).toBe(255);
  expect(mask[300*w+w-35]).toBe(0);
  expect(mask[45*w+50]).toBe(0);
});
function ruledPage(curved:boolean){
  const a=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const t=x/(w-1)-.5, v=y/h;
    // Bend in opposite directions above and below the page midpoint,
    // with a stronger localized deformation at the right-hand spine.
    const bend=curved?h*((.5-v)*.15*t*t+(.5-v)*.18*t*t*t):0;
    const yy=y-bend,dist=Math.abs(yy-19*Math.round(yy/19));
    const paper=190-30*x/w-((x>100&&x<225&&y>150&&y<470)?28:0);
    a[y*w+x]=Math.round(paper-23*Math.max(0,1-dist/1.4));
  }
  return a;
}
test("regional mesh detects faint curved notebook lines without flattening straight ruled paper",()=>{
  const curved=estimatePageMesh(ruledPage(true),w,h);
  expect(curved).toBeDefined();
  expect(curved![0].bow>0).toBe(true);
  expect(curved![2].bow<0).toBe(true);
  expect(estimatePageMesh(ruledPage(false),w,h)).toBeUndefined();
  expect(estimatePageMesh(new Uint8Array(w*h).fill(120),w,h)).toBeUndefined();
});
