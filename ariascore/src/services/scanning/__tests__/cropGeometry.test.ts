import {cropDimensions,cropHomography,fullCrop,isFullCrop,isValidCrop,moveCropCorner,projectCrop,uprightSize,type CropQuad} from "../cropGeometry";
test("full crop is identity and preserves dimensions",()=>{
  const q=fullCrop();
  expect(isFullCrop(q)).toBe(true);
  expect(cropHomography(q)).toEqual([1,0,0,0,1,0,0,0,1]);
  expect(cropDimensions(q,1200,1600)).toEqual({width:1200,height:1600});
  expect(uprightSize(1600,1200,90)).toEqual({width:1200,height:1600});
});
test("projective correction maps every corner and keeps straight lines straight",()=>{
  const q:CropQuad=[{x:.15,y:.08},{x:.8,y:.17},{x:.94,y:.9},{x:.04,y:.86}];
  const m=cropHomography(q);
  [[0,0],[1,0],[1,1],[0,1]].forEach(([u,v],i)=>{
    const p=projectCrop(m,u,v);
    expect(p.x).toBeCloseTo(q[i].x,8);expect(p.y).toBeCloseTo(q[i].y,8);
  });
  const a=projectCrop(m,0,.5),b=projectCrop(m,.5,.5),c=projectCrop(m,1,.5);
  expect((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)).toBeCloseTo(0,8);
  const d=cropDimensions(q,2000,3000,480);
  expect(Math.max(d.width,d.height)).toBeLessThanOrEqual(480);
});
test("crossed and collapsed corners are rejected; dragging clamps to bounds",()=>{
  const q=fullCrop();
  expect(isValidCrop([q[0],q[2],q[1],q[3]])).toBe(false);
  expect(moveCropCorner(q,0,{x:1,y:1})).toBe(q);
  expect(moveCropCorner(q,0,{x:-.5,y:.1})[0]).toEqual({x:0,y:.1});
});
