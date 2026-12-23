import {estimatePaperBackground,normalizePaperLuma,normalizeBlackWhiteLuma} from "../shadowCorrection";

test("removes a hard shadow from paper without treating staff lines as illumination",()=>{
  const w=120,h=160,pixels=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const paper=x<48?82:222;
    const ink=y%15===4 && x>6&&x<114;
    pixels[y*w+x]=ink?Math.round(paper*.18):paper;
  }
  const bg=estimatePaperBackground(pixels,w,h);
  for(const x of [20,42,47,48,50,80]){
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

test("does not introduce rectangular illumination steps around dense notation on gradually shaded paper",()=>{
  const w=180,h=220,pixels=new Uint8Array(w*h),paper=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    paper[i]=Math.round(155+35*Math.sin(x/53+y/32)+25*Math.tanh((x+y-170)/48));
    const ink=(x>10&&x<170&&y%12===4)||(x>=70&&x<=82&&y>=55&&y<=80);
    pixels[i]=ink?Math.round(paper[i]*.25):paper[i];
  }
  const bg=estimatePaperBackground(pixels,w,h);
  let maxStep=0,maxError=0;
  for(let y=15;y<h-15;y++)for(let x=15;x<w-15;x++){
    const i=y*w+x;
    maxStep=Math.max(maxStep,Math.abs(bg[i]-bg[i+1]),Math.abs(bg[i]-bg[i+w]));
    maxError=Math.max(maxError,Math.abs(bg[i]-paper[i]));
  }
  expect(maxStep).toBeLessThanOrEqual(4);
  expect(maxError).toBeLessThanOrEqual(8);
  const denseInk=65*w+75;
  expect(normalizePaperLuma(pixels[denseInk]/255,bg[denseInk]/255)).toBeLessThan(.3);
});

test("cleans uneven paper to white without discarding moderate and thin ink",()=>{
  for(const paper of [.36,.52,.86]){
    expect(normalizeBlackWhiteLuma(paper*.92,paper,.5)).toBeCloseTo(1,5);
    expect(normalizeBlackWhiteLuma(paper*.20,paper,.5)).toBeCloseTo(0,5);
    const fine=normalizeBlackWhiteLuma(paper*.75,paper,.5);
    expect(fine).toBeGreaterThan(.25);
    expect(fine).toBeLessThan(.85);
    expect(normalizeBlackWhiteLuma(paper*.75,paper,0)).toBeCloseTo(paper*.75,5);
    expect(normalizeBlackWhiteLuma(paper*.80,paper,1)).toBeCloseTo(1,5);
    expect(normalizeBlackWhiteLuma(paper*.35,paper,1)).toBeCloseTo(0,5);
  }
});
