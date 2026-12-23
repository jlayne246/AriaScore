import {estimatePaperBackground,normalizePaperLuma} from "../shadowCorrection";

test("removes a hard shadow from paper without treating staff lines as illumination",()=>{
  const w=120,h=160,pixels=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const paper=x<48?82:222;
    const ink=y%15===4 && x>6&&x<114;
    pixels[y*w+x]=ink?Math.round(paper*.18):paper;
  }
  const bg=estimatePaperBackground(pixels,w,h);
  for(const x of [20,42,50,80]){
    const p=60*w+x,i=64*w+x;
    expect(normalizePaperLuma(pixels[p]/255,bg[p]/255)).toBeCloseTo(.96,2);
    expect(normalizePaperLuma(pixels[i]/255,bg[i]/255)).toBeLessThan(.22);
  }
});
test("levels a smoothly shaded page and caps gain in near-black regions",()=>{
  const w=120,h=160,pixels=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)pixels[y*w+x]=Math.round(85+140*x/(w-1));
  const bg=estimatePaperBackground(pixels,w,h);
  for(const x of [10,50,100]){
    const i=80*w+x;
    expect(normalizePaperLuma(pixels[i]/255,bg[i]/255)).toBeCloseTo(.96,1);
  }
  expect(normalizePaperLuma(.04,.05)).toBeLessThan(.17);
  expect(normalizePaperLuma(.98,.99)).toBeGreaterThanOrEqual(.98);
});

test("corrects both hard and diagonal shadows while preserving ink and allowing zero strength",()=>{
 const w=160,h=200,gray=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const paper=x<50+y*.2?70:205;
   gray[y*w+x]=y%16===5&&x>8&&x<w-8?paper*.24:paper;
 }
 const bg=estimatePaperBackground(gray,w,h);
 for(const x of [20,115]){
   const p=80*w+x,i=85*w+x;
   const value=gray[p]/255;
   expect(normalizePaperLuma(value,bg[p]/255)).toBeCloseTo(.96,1);
   expect(normalizePaperLuma(gray[i]/255,bg[i]/255)).toBeLessThan(.26);
   expect(normalizePaperLuma(value,bg[p]/255,0)).toBeCloseTo(value);
   expect(normalizePaperLuma(value,bg[p]/255,.5)).toBeCloseTo((.96+value)/2,1);
 }
});
