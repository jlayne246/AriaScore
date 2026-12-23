// Corners are normalized to the upright source image, clockwise from top left.
export type CropPoint = { x: number; y: number };
export type CropQuad = [CropPoint, CropPoint, CropPoint, CropPoint];
export const fullCrop = ():CropQuad => [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
export const isFullCrop = (q:CropQuad) => { const full=fullCrop(); return q.length===4&&q.every((p,i)=>p.x===full[i].x&&p.y===full[i].y); };
export function isValidCrop(q:CropQuad) {
  if(q.length!==4 || q.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1))return false;
  return q.every((a,i)=>{
    const b=q[(i+1)%4],c=q[(i+2)%4];
    return (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)>0.0005;
  }) && q.reduce((sum,a,i)=>{const b=q[(i+1)%4];return sum+a.x*b.y-a.y*b.x;},0)>0.004;
}
export function moveCropCorner(q:CropQuad,index:number,p:CropPoint):CropQuad {
  const next=q.map((v,i)=>i===index?{x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))}:v) as CropQuad;
  return isValidCrop(next)?next:q;
}
// User rotation is a display transform, distinct from the source image's
// EXIF orientation. Keep persisted crop corners in their original coordinates.
const quarterTurns=(rotation:number)=>((Math.round(rotation/90)%4)+4)%4;
function rotateCropPoint(p:CropPoint,turns:number):CropPoint {
  switch(turns){
    case 1:return {x:1-p.y,y:p.x};
    case 2:return {x:1-p.x,y:1-p.y};
    case 3:return {x:p.y,y:1-p.x};
    default:return p;
  }
}
export function rotatedCropQuad(q:CropQuad,rotation:number):CropQuad {
  const turns=quarterTurns(rotation);
  // The old bottom-left becomes the displayed top-left after a clockwise
  // quarter turn. Renumber handles clockwise in the displayed orientation.
  return q.map((_,i)=>rotateCropPoint(q[(i-turns+4)%4],turns)) as CropQuad;
}
export function moveRotatedCropCorner(q:CropQuad,rotation:number,index:number,p:CropPoint):CropQuad {
  const turns=quarterTurns(rotation);
  return moveCropCorner(q,(index-turns+4)%4,rotateCropPoint(p,(4-turns)%4));
}
export function uprightSize(width:number,height:number,rotation:number) {
  return rotation%180===0?{width,height}:{width:height,height:width};
}
export function cropDimensions(q:CropQuad,width:number,height:number,maxEdge=Infinity) {
  if(!isValidCrop(q))throw new Error("Invalid crop corners.");
  const distance=(a:CropPoint,b:CropPoint)=>Math.hypot((a.x-b.x)*width,(a.y-b.y)*height);
  const w=Math.max(distance(q[0],q[1]),distance(q[3],q[2]));
  const h=Math.max(distance(q[0],q[3]),distance(q[1],q[2]));
  const scale=Math.min(1,maxEdge/Math.max(w,h),Math.sqrt(20_000_000/(w*h)));
  return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
}
// Destination UV -> upright source UV, using a genuine projective transform.
export function cropHomography(q:CropQuad):number[] {
  if(!isValidCrop(q))throw new Error("Invalid crop corners.");
  const [a,b,c,d]=q;
  const dx1=b.x-c.x, dx2=d.x-c.x, dx3=a.x-b.x+c.x-d.x;
  const dy1=b.y-c.y, dy2=d.y-c.y, dy3=a.y-b.y+c.y-d.y;
  const den=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/den||0,h=(dx1*dy3-dx3*dy1)/den||0;
  return [b.x-a.x+g*b.x,d.x-a.x+h*d.x,a.x,b.y-a.y+g*b.y,d.y-a.y+h*d.y,a.y,g,h,1];
}
export function projectCrop(m:number[],u:number,v:number):CropPoint {
  const w=m[6]*u+m[7]*v+m[8];
  return {x:(m[0]*u+m[1]*v+m[2])/w,y:(m[3]*u+m[4]*v+m[5])/w};
}
