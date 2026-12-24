import {edgeCleanupMask,estimatePageCurve} from "../pageFinishing";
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
