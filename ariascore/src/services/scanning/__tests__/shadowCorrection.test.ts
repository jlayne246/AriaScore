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
