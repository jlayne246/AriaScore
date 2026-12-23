import {captureLighting,detectPage,rgbaToGray,rotateGray,similarQuads,smoothQuad,updateLiveOutline,type GrayImage} from "../pageDetection";
import type {CropQuad} from "../cropGeometry";

const w=200,h=240;
const quad:CropQuad=[{x:.21,y:.12},{x:.80,y:.18},{x:.88,y:.86},{x:.13,y:.90}];
function fixture(q:CropQuad,background=65,paper=220,notation=true):GrayImage {
 const pixels=new Uint8Array(w*h).fill(background);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const nx=x/(w-1),ny=y/(h-1);
   if(q.every((a,i)=>{const b=q[(i+1)%4];return (b.x-a.x)*(ny-a.y)-(b.y-a.y)*(nx-a.x)>=0;})){
     pixels[y*w+x]=notation&&x>w*.30&&x<w*.67&&y%16<2?38:paper;
   }
 }
 return {width:w,height:h,pixels};
}
test("detects skewed paper with staff lines and estimates all four corners",()=>{
 const result=detectPage(fixture(quad));
 expect(result).toBeDefined();
 expect(similarQuads(result!.quad,quad,.035)).toBe(true);
});
test("declines blank views, clipped sheets, circles and low contrast",()=>{
 expect(detectPage({width:w,height:h,pixels:new Uint8Array(w*h).fill(150)})).toBeUndefined();
 expect(detectPage(fixture([{x:0,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:0,y:.9}]))).toBeUndefined();
 expect(detectPage(fixture(quad,150,158))).toBeUndefined();
 const circle=new Uint8Array(w*h).fill(50);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.hypot(x-w/2,y-h/2)<70)circle[y*w+x]=230;
 expect(detectPage({width:w,height:h,pixels:circle})).toBeUndefined();
});
test("handles image row padding, channel ordering and upright orientation",()=>{
 const gray=rgbaToGray(Uint8Array.from([255,0,0,255, 0,0,255,255, 0,0,0,0]),2,1,"BGRA");
 expect(gray?.pixels[0]).toBe(28);expect(gray?.pixels[1]).toBe(76);
 expect([...rotateGray({width:2,height:3,pixels:Uint8Array.from([1,2,3,4,5,6])},90).pixels]).toEqual([5,3,1,6,4,2]);
 expect([...rotateGray({width:2,height:3,pixels:Uint8Array.from([1,2,3,4,5,6])},270).pixels]).toEqual([2,4,6,1,3,5]);
 expect(similarQuads(smoothQuad(quad,quad),quad)).toBe(true);
});

function boundFixture(side:"left"|"right",crease=true):GrayImage {
 const pixels=new Uint8Array(w*h).fill(55);
 for(let y=24;y<h-24;y++){
   const seam=(side==="left"?145:55)+Math.round((y-h/2)*.08);
   const start=side==="left"?24:0,end=side==="left"?w:176;
   for(let x=start;x<end;x++){
     const groove=crease&&Math.abs(x-seam)<=2;
     const staff=y%19<2&&Math.abs(x-seam)>12&&x>start+9&&x<end-9;
     pixels[y*w+x]=groove?138:staff?48:224;
   }
 }
 return {width:w,height:h,pixels};
}
test.each(["left","right"] as const)("separates the centred %s leaf from its adjacent clipped page",side=>{
 const result=detectPage(boundFixture(side));
 expect(result).toBeDefined();
 const p=result!.quad;
 if(side==="left"){expect(p[0].x).toBeCloseTo(.12,1);expect(p[1].x).toBeGreaterThan(.65);expect(p[1].x).toBeLessThan(.76);}
 else{expect(p[0].x).toBeGreaterThan(.22);expect(p[0].x).toBeLessThan(.35);expect(p[1].x).toBeGreaterThan(.84);}
});
test("does not invent a spine when adjoining paper has no visible crease",()=>{
 expect(detectPage(boundFixture("left",false))).toBeUndefined();
});

// A stapled score may have no dark valley at the fold: one leaf is smoothly
// shaded, the other is gently lit, and their top/bottom contours meet at a step.
function softFoldFixture(side:"left"|"right",withFold=true,withContour=true):GrayImage {
 const pixels=new Uint8Array(w*h).fill(42);
 const mirror=side==="left";
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const px=mirror?w-1-x:x;
   const seam=52;
   const adjacent=px<seam;
   const top=adjacent&&withContour?31:40;
   const bottom=adjacent&&withContour?h-27:h-38;
   if(y<top||y>bottom||px>184)continue;
   const light=164-Math.round(20*y/h);
   pixels[y*w+x]=light+(adjacent&&withFold?16:0);
   // Horizontal notation plus interrupted barlines.
   if(!adjacent&&px>seam+13&&px<172&&((y%22===0&&y>65&&y<190)||(px%24===0&&y%29<7&&y>65&&y<190)))pixels[y*w+x]=64;
 }
 return {width:w,height:h,pixels};
}
test.each(["left","right"] as const)("recognizes a shallow fold with contour junctions on the %s leaf",side=>{
 const result=detectPage(softFoldFixture(side));
 expect(result).toBeDefined();
 const crop=result!.quad;
 if(side==="right"){expect(crop[0].x).toBeGreaterThan(.22);expect(crop[0].x).toBeLessThan(.30);expect(crop[1].x).toBeGreaterThan(.88);}
 else{expect(crop[1].x).toBeGreaterThan(.70);expect(crop[1].x).toBeLessThan(.79);expect(crop[0].x).toBeLessThan(.12);}
});
test("does not use a faint stripe as a spine without corroborating contour junctions",()=>{
 expect(detectPage(softFoldFixture("right",true,false))).toBeUndefined();
});
test("does not invent a shallow fold from contour changes alone",()=>{
 expect(detectPage(softFoldFixture("right",false,true))).toBeUndefined();
});

test("holds confirmed live boundaries through brief misses and clears them after 1000ms",()=>{
 const tentative=updateLiveOutline(undefined,quad,0);
 expect(tentative?.stable).toBe(false);
 expect(updateLiveOutline(tentative,undefined,100)).toBeUndefined();
 const stable=updateLiveOutline(tentative,quad,180);
 expect(stable?.stable).toBe(true);
 expect(updateLiveOutline(stable,undefined,800)).toBe(stable);
 expect(updateLiveOutline(stable,undefined,1180)).toBeUndefined();
 expect(updateLiveOutline(stable,quad,1190)?.stable).toBe(false);
});
test("replaces an old stable outline immediately when a different page is found",()=>{
 const stable=updateLiveOutline(updateLiveOutline(undefined,quad,0),quad,180);
 const different=quad.map(p=>({x:p.x+.08,y:p.y})) as CropQuad;
 const next=updateLiveOutline(stable,different,300);
 expect(next?.quad).toEqual(different);
 expect(next?.stable).toBe(false);
 expect(updateLiveOutline(next,different,480)?.stable).toBe(true);
});

// Spiral-bound leaf near the camera's edge. Bright metal loops repeatedly
// interrupt the dark gutter; the book's other leaf runs out of the frame.
function spiralFixture(mirror:boolean, binding=true):GrayImage {
 const pixels=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const px=mirror?w-1-x:x,seam=27+Math.round((y-h/2)*.015);
   const top=24+Math.round(px*.015),bottom=215-Math.round(px*.025);
   const end=179-Math.round((y-h/2)*.025);
   let v=42+(px*7+y*3)%43;
   if(y>=top&&y<=bottom&&px<end){
     v=px<seam?142:174;
     if(!binding)v=174;
     if(binding&&Math.abs(px-seam)<=2&&y%12<7)v=74;
     if(binding&&Math.abs(px-seam)<=5&&y%12===7)v=205;
     if(px>seam+15&&px<end-10&&y%19<2)v=78;
   }
   pixels[y*w+x]=v;
 }
 return {width:w,height:h,pixels};
}
test.each([false,true])("finds an interrupted off-centre spiral binding (mirrored=%s)",mirror=>{
 const result=detectPage(spiralFixture(mirror));
 expect(result).toBeDefined();
 const edge=mirror?result!.quad[1].x:result!.quad[0].x;
 expect(edge).toBeCloseTo(mirror?.865:.135,1);
});
test("does not invent an off-centre binding on an uninterrupted clipped sheet",()=>{
 expect(detectPage(spiralFixture(false,false))).toBeUndefined();
});

// Curved, open music book: the inner edge is a broad shallow shadow,
 // while the three outer edges remain sharply contrasted against the desk.
function curvedBook(mirror:boolean,hasGutter=true):GrayImage {
 const width=192,height=256,pixels=new Uint8Array(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const px=mirror?width-1-x:x;
   const gutter=138+(y-height/2)*.012;
   const outside=42-(y-height/2)*.025;
   const top=45+Math.round(4*Math.cos((px-42)/96*Math.PI));
   const bottom=205-Math.round(3*Math.cos((px-42)/96*Math.PI));
   let v=68+(px*7+y*3)%28;
   // irregular objects beside the book; not a part of the page contour
   if(px<outside-5&&y>65&&y<100&&px>12)v=130;
   if(px>=outside&&y>=top&&y<=bottom){
     const lighting=176-22*y/height+(px>gutter?-4:8);
     const shadow=hasGutter?26*Math.exp(-((px-gutter)**2)/28):0;
     v=lighting-shadow;
     if(Math.abs(px-gutter)>13&&px>outside+10&&y>top+18&&y<bottom-12&&y%13===2)v-=55;
   }
   pixels[y*width+x]=v;
 }
 return {width,height,pixels};
}
test.each([false,true])("finds a curved book leaf with a broad gutter (mirrored=%s)",mirror=>{
 const result=detectPage(curvedBook(mirror));
 expect(result).toBeDefined();
 const q=result!.quad;
 if(mirror){expect(q[0].x).toBeCloseTo(.28,1);expect(q[1].x).toBeCloseTo(.80,1);}
 else{expect(q[0].x).toBeCloseTo(.21,1);expect(q[1].x).toBeCloseTo(.73,1);}
 expect(q[0].y).toBeCloseTo(.17,1);
 expect(q[2].y).toBeCloseTo(.81,1);
});
test("rejects a similarly lit clipped sheet without a gutter",()=>{
 expect(detectPage(curvedBook(false,false))).toBeUndefined();
});
test("stable tracking smooths moderate edge jitter without resetting confidence",()=>{
 const stable=updateLiveOutline(updateLiveOutline(undefined,quad,0),quad,180);
 const jitter=quad.map(p=>({x:p.x+.05,y:p.y})) as CropQuad;
 const next=updateLiveOutline(stable,jitter,400);
 expect(next?.stable).toBe(true);
 expect(next!.quad[0].x).toBeCloseTo(quad[0].x+.02);
});

function applyDeviceShadow(image:GrayImage,uniform=false):GrayImage {
 const {width,height,pixels}=image;
 const shaded=Uint8Array.from(pixels,(v,i)=>{
   const x=i%width,y=Math.floor(i/width);
   return Math.round(v*(uniform?.37:x<width*.48+y*.05?.35:1));
 });
 return {width,height,pixels:shaded};
}
test.each([false,true])("detects a book leaf under device shadow on either side (mirrored=%s)",mirror=>{
 const book=curvedBook(mirror);
 for(const dark of [false,true]){
   const shaded=applyDeviceShadow(book,dark);
   const q=detectPage(shaded)?.quad;
   expect(q).toBeDefined();
   expect(q![0].x).toBeCloseTo(mirror?.28:.21,1);
   expect(q![1].x).toBeCloseTo(mirror?.80:.73,1);
 }
});
test("recovers a full loose sheet across a hard device shadow",()=>{
 const page:CropQuad=[{x:.2,y:.17},{x:.8,y:.17},{x:.8,y:.86},{x:.2,y:.86}];
 const shaded=applyDeviceShadow(fixture(page,75,190,true));
 expect(captureLighting(shaded)).toBe("uneven");
 const result=detectPage(shaded);
 expect(result).toBeDefined();
 expect(similarQuads(result!.quad,page,.065)).toBe(true);
});
test("does not mistake a device shadow on the desk for a sheet",()=>{
 const image:GrayImage={width:w,height:h,pixels:new Uint8Array(w*h).fill(160)};
 expect(detectPage(applyDeviceShadow(image))).toBeUndefined();
 expect(captureLighting(applyDeviceShadow(image,true))).toBe("dim");
});

test("detects an A5-sized low-contrast sheet occupying only the centre of a shaded view",()=>{
 const q:CropQuad=[{x:.33,y:.25},{x:.67,y:.25},{x:.67,y:.75},{x:.33,y:.75}];
 const photo=applyDeviceShadow(fixture(q,132,171,false));
 const found=detectPage(photo);
 expect(found).toBeDefined();
 expect(similarQuads(found!.quad,q,.055)).toBe(true);
});


// A dark cable crosses the outside corner and extends onto the desk.
// The other portions of both intersecting edges remain visible.
function cornerCable(image:GrayImage,cornerX:number,cornerY:number,mirror:boolean,thickness=7):GrayImage {
 const {width,height,pixels}=image;
 return {...image,pixels:Uint8Array.from(pixels,(p,i)=>{
   const x=i%width,y=Math.floor(i/width),dx=(x-cornerX)*(mirror?-1:1),dy=y-cornerY;
   return Math.abs(dx-dy+22)<thickness&&Math.abs(dx)<width*.23&&Math.abs(dy)<height*.23?22:p;
 })};
}
test.each([false,true])("recovers the outer corner of a book with a cable crossing it (mirrored=%s)",mirror=>{
 const image=curvedBook(mirror);
 const base=detectPage(image)!.quad;
 const corner=base[mirror?1:0];
 const occluded=cornerCable(image,corner.x*(image.width-1),corner.y*(image.height-1),!mirror,12);
 const found=detectPage(occluded)?.quad;
 expect(found).toBeDefined();
 expect(similarQuads(found!,base,.045)).toBe(true);
});
test.each([false,true])("recovers a partly hidden loose-sheet corner (mirrored=%s)",mirror=>{
 const page:CropQuad=[{x:.19,y:.14},{x:.81,y:.14},{x:.81,y:.86},{x:.19,y:.86}];
 const c=page[mirror?0:1];
 const image=cornerCable(fixture(page),c.x*(w-1),c.y*(h-1),mirror,12);
 const found=detectPage(image)?.quad;
 expect(found).toBeDefined();
 expect(similarQuads(found!,page,.045)).toBe(true);
});

// A facing page with a narrow shaded binding, plus a pale note protruding
// behind the target leaf. The note obscures the central part of the top edge.
function overlappingBook(mirror:boolean):GrayImage{
 const width=192,height=256,pixels=new Uint8Array(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const px=mirror?width-1-x:x;
   const seam=35,outer=157,top=43,bottom=220;
   let v=100+(px*5+y*7)%15;
   if(px>=49&&px<=134&&y>=16&&y<top)v=205;
   if(px<outer&&y>=top&&y<=bottom){
     const paper=px<seam?190:211;
     v=paper;
     if(px===seam-1)v-=13;
     if(px===seam)v-=25;
     if(Math.abs(px-seam)>10&&px<outer-9&&y%13===2&&y>top+12&&y<bottom-10)v=55;
   }
   pixels[y*width+x]=Math.round(v*(y>110?.55:1));
 }
 return {width,height,pixels};
}
test.each([false,true])("keeps a protruding loose sheet out of the book crop (mirrored=%s)",mirror=>{
 const q=detectPage(overlappingBook(mirror))?.quad;
 expect(q).toBeDefined();
 expect(q![0].y).toBeGreaterThan(.105);
 expect(q![1].y).toBeGreaterThan(.105);
 expect(q![0].y).toBeLessThan(.23);
 expect(q![1].y).toBeLessThan(.23);
 expect(q![2].y).toBeCloseTo(.86,1);
 expect(q![0].x).toBeCloseTo(.18,1);
 expect(q![1].x).toBeCloseTo(.82,1);
});
