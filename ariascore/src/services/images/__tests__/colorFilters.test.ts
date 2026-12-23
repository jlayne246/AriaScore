import { defaultScanFilterStrength, usesShadowCorrection, scanFilterMatrix, readerColorMatrix, readerPaper, invertedInk } from "../colorFilters";

function apply(matrix:number[], rgb:number[]) {
  return [0,1,2].map(i=>Math.max(0,Math.min(1,matrix.slice(i*5,i*5+4).reduce((sum,x,j)=>sum+x*(rgb[j]??1),matrix[i*5+4]))));
}
test("zero scan strength preserves original",()=>expect(scanFilterMatrix("enhanced",0)).toEqual(scanFilterMatrix("original")));
test("grayscale uses luminance, black and white increases contrast",()=>{
  const gray=apply(scanFilterMatrix("grayscale"),[1,0,0]);
  expect(gray[0]).toBeCloseTo(0.2126);expect(gray[0]).toEqual(gray[1]);expect(gray[1]).toEqual(gray[2]);
  expect(apply(scanFilterMatrix("blackWhite"),[0.1,0.1,0.1])).toEqual([0,0,0]);
  expect(apply(scanFilterMatrix("blackWhite"),[0.9,0.9,0.9])).toEqual([1,1,1]);
});
test("reader colours preserve black in sepia and invert paper and ink",()=>{
  expect(apply(readerColorMatrix("sepia"),[0,0,0])).toEqual([0,0,0]);
  expect(readerPaper("sepia")).toBe("#f8f0df");
  expect(apply(readerColorMatrix("sepia"),[1,1,1])).toEqual([248/255,240/255,223/255]);
  expect(apply(readerColorMatrix("inverted"),[0,0,0])).toEqual([1,1,1]);
  expect(apply(readerColorMatrix("inverted"),[1,1,1])).toEqual([0,0,0]);
  expect(readerPaper("inverted")).toBe("#000000");
  expect(invertedInk("#000")).toBe("#b8b8b8");
  expect(invertedInk("#ffff00")).toBe("#ffff00");
});

test("gentler defaults protect detail and music preset keeps dark ink",()=>{expect(defaultScanFilterStrength("enhanced")).toBe(0.55);expect(defaultScanFilterStrength("blackWhite")).toBe(0.5);expect(apply(scanFilterMatrix("music"),[0.2,0.2,0.2])[0]).toBeCloseTo(0);expect(apply(scanFilterMatrix("music"),[0.5,0.5,0.5])[0]).toBeCloseTo(0.385);});

test("monochrome presets never leak source colour at partial or zero strength",()=>{
  for(const filter of ["grayscale","blackWhite","music"] as const) {
    for(const strength of [0,.25,.5,.75,1]) {
      const [r,g,b]=apply(scanFilterMatrix(filter,strength),[.2,.75,.85]);
      expect(r).toBeCloseTo(g);expect(g).toBeCloseTo(b);
    }
  }
});

// Defocused ink and antialiased staff lines retain contrast even after
// illumination correction raises their luminance close to the paper.
test("black and white preserves midtones at its default and full strength",()=>{
  for(const strength of [.5,1]){
    const m=scanFilterMatrix("blackWhite",strength);
    const gray=(luma:number)=>apply(m,[luma,luma,luma])[0];
    expect(gray(.7)).toBeLessThan(.7);
    expect(gray(.8)).toBeLessThan(.85);
    expect(gray(.85)).toBeLessThan(.94);
    expect(gray(.96)).toBeGreaterThan(.97);
  }
});

test("shadow removal uses the same correction route as music and B&W, with no color matrix",()=>{
 expect(usesShadowCorrection("shadows")).toBe(true);
 expect(usesShadowCorrection("music")).toBe(true);
 expect(usesShadowCorrection("blackWhite")).toBe(true);
 expect(usesShadowCorrection("original")).toBe(false);
 expect(scanFilterMatrix("shadows",.7)).toEqual(scanFilterMatrix("original"));
});
