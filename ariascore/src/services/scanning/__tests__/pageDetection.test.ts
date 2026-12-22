import {detectPage,rgbaToGray,rotateGray,similarQuads,smoothQuad,type GrayImage} from "../pageDetection";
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
