// Conservative finishing of an already perspective-corrected page. No
// source pixels are modified and all measurements are in page coordinates.
export const FINISH_ANALYSIS_EDGE=640;
export type PageCurve={linear:number;bow:number};

// Remove only narrow, edge-connected, dark background strips with a
// visible transition into clear paper. Never trim the page dimensions.
export function edgeCleanupMask(gray:Uint8Array,w:number,h:number):Uint8Array {
  const mask=new Uint8Array(w*h);
  if(w<80||h<80||gray.length!==w*h)return mask;
  for(let edge=0;edge<4;edge++){
    const vertical=edge<2;
    const length=vertical?h:w,depth=vertical?w:h;
    const narrow=Math.max(2,Math.floor(depth*.028));
    const max=Math.max(narrow,Math.floor(depth*.075));
    const index=(along:number,inward:number)=>vertical?along*w+(edge===0?inward:w-1-inward):(edge===2?inward:h-1-inward)*w+along;
    const runs=new Uint8Array(length);
    for(let i=0;i<length;i++){
      // Estimate nearby paper from a narrow patch well inside the edge.
      const patch:number[]=[];
      for(let a=Math.max(0,i-4);a<=Math.min(length-1,i+4);a+=2)
        for(let d=max+2;d<Math.min(depth,Math.ceil(depth*.12));d+=3)patch.push(gray[index(a,d)]);
      if(!patch.length)continue;
      patch.sort((a,b)=>a-b);
      const paper=patch[Math.floor(patch.length*.75)];
      if(paper<75)continue;
      const dark=Math.min(paper*.64,paper-35);
      let d=0;
      while(d<=max&&gray[index(i,d)]<dark)d++;
      if(d===0||d>max)continue;
      // Require clear paper just past the strip, not a run through
      // printed material or a large region outside the actual page.
      let clear=0;
      for(let k=0;k<4;k++)if(gray[index(i,d+k)]>=paper*.78)clear++;
      if(clear>=3){
        if(d<=narrow){runs[i]=d;continue;}
        // Wider background requires a clear, unusually dark region, not
        // merely a shaded page margin. Avoid masking an ambiguous edge.
        let darkCount=0;
        for(let k=0;k<d;k++)if(gray[index(i,k)]<paper*.38)darkCount++;
        if(darkCount>=d*.9)runs[i]=d;
      }
    }
    // A symbol touching an edge is usually a short or isolated run.
    // Require continuous support; single-pixel slivers must be longer.
    let start=0;
    while(start<length){
      if(!runs[start]){start++;continue;}
      let end=start+1,thick=runs[start]>1?1:0;
      while(end<length&&runs[end]){if(runs[end]>1)thick++;end++;}
      const n=end-start;
      let wide=0,jumps=0;
      for(let i=start;i<end;i++){
        if(runs[i]>narrow)wide++;
        if(i>start&&Math.abs(runs[i]-runs[i-1])>Math.max(2,Math.round(depth*.008)))jumps++;
      }
      // A long continuous edge with a smooth width is likely the desk or
      // background, including a tapered wedge at a curved page corner.
      const coherentWide=n>=length*.30&&wide>=n*.15&&jumps<=n*.08;
      if(n>=Math.max(6,Math.ceil(length*.012))&&(thick>=n*.4||n>=length*.08)){
        for(let i=start;i<end;i++)if(runs[i]<=narrow||coherentWide)for(let d=0;d<runs[i];d++)mask[index(i,d)]=255;
      }
      start=end;
    }
  }
  return mask;
}

// Horizontal stroke energy in narrow vertical strips. Taking local
// vertical contrast (instead of brightness) suppresses paper shading.
function profile(gray:Uint8Array,w:number,h:number,center:number){
  const out=new Float32Array(h),cx=Math.round(center*(w-1)),radius=Math.max(2,Math.round(w*.011));
  for(let y=3;y<h-3;y++){
    let sum=0;
    for(let x=cx-radius;x<=cx+radius;x++){
      const p=gray[y*w+x];
      const bg=Math.max(gray[(y-3)*w+x],gray[(y+3)*w+x]);
      sum+=Math.max(0,bg-p-8);
    }
    out[y]=sum/(2*radius+1);
  }
  return out;
}
function similarity(a:Float32Array,b:Float32Array,shift:number,lo:number,hi:number){
  let xy=0,xx=0,yy=0;
  for(let y=lo;y<hi;y++){
    const x=a[y],v=b[y+shift]??0;
    xy+=x*v;xx+=x*x;yy+=v*v;
  }
  return xx>0&&yy>0?xy/Math.sqrt(xx*yy):0;
}
// Only correct a smooth bow when several independent horizontal-stroke
// regions agree. Search a global model rather than accumulating pairwise
// shifts, which can accidentally jump by one staff-line spacing.
export function estimatePageCurve(gray:Uint8Array,w:number,h:number):PageCurve|undefined {
  if(w<200||h<300||gray.length!==w*h)return;
  const centers=Array.from({length:9},(_,i)=>.14+i*.09);
  const profiles=centers.map(x=>profile(gray,w,h,x));
  const bands=Array.from({length:5},(_,i)=>[Math.round(h*(.09+.164*i)),Math.round(h*(.09+.164*(i+1)))]);
  const active=bands.map(([lo,hi])=>{
    let peaks=0;for(let y=lo+1;y<hi-1;y++)if(profiles[4][y]>11&&profiles[4][y]>=profiles[4][y-1]&&profiles[4][y]>profiles[4][y+1])peaks++;
    return peaks>=5;
  });
  if(active.filter(Boolean).length<2)return;
  const maxShift=Math.round(h*.035);
  // Precompute normalized correlations for each strip/region/shift.
  const tables=profiles.map((p,i)=>bands.map(([lo,hi],band)=>{
    const v=new Float32Array(maxShift*2+1);
    if(i!==4&&active[band])for(let d=-maxShift;d<=maxShift;d++)v[d+maxShift]=similarity(profiles[4],p,d,lo,hi);
    return v;
  }));
  function scores(linear:number,bow:number){
    const values:number[]=[];
    for(let band=0;band<bands.length;band++){
      if(!active[band])continue;
      let sum=0,count=0;
      for(let i=0;i<9;i++){
        if(i===4)continue;
        const t=centers[i]-.5,d=h*(linear*t+bow*t*t),low=Math.floor(d),f=d-low;
        if(low < -maxShift||low>=maxShift)return [];
        const tab=tables[i][band];
        sum+=(1-f)*tab[low+maxShift]+f*tab[low+maxShift+1];count++;
      }
      values.push(sum/count);
    }
    return values;
  }
  const baseline=scores(0,0);
  let best={linear:0,bow:0,value:baseline.reduce((a,b)=>a+b,0)/baseline.length,regions:baseline};
  // Coarse-to-fine bounded search. Model parameters normalized to height.
  const evaluate=(linear:number,bow:number)=>{
    if(Math.max(Math.abs(-.5*linear+.25*bow),Math.abs(.5*linear+.25*bow))>.035)return;
    const regions=scores(linear,bow);
    if(!regions.length)return;
    const value=regions.reduce((a,b)=>a+b,0)/regions.length;
    if(value>best.value)best={linear,bow,value,regions};
  };
  for(let l=-.06;l<=.0601;l+=.005)for(let b=-.14;b<=.1401;b+=.01)evaluate(l,b);
  const coarse={...best};
  for(let l=coarse.linear-.005;l<=coarse.linear+.0051;l+=.001)for(let b=coarse.bow-.01;b<=coarse.bow+.0101;b+=.002)evaluate(l,b);
  const gain=best.regions.map((v,i)=>v-baseline[i]);
  // Reject weak/ambiguous improvements and purely straight tilt.
  if(Math.abs(best.bow)*.16*h<2.5||best.value<.49||
     gain.filter((v,i)=>v>.07&&best.regions[i]>.48).length<2||
     gain.some(v=>v<-.075)||gain.reduce((a,b)=>a+b,0)/gain.length<.055)return;
  return {linear:best.linear,bow:best.bow};
}


export type MeshCurve=PageCurve&{cubic:number};
export type PageMesh=[MeshCurve,MeshCurve,MeshCurve];
const zeroCurve=():MeshCurve=>({linear:0,bow:0,cubic:0});

// Each of three overlapping vertical regions gets its own horizontal
// warp. A cubic component handles the predominantly one-sided curvature
// of a bound page, rather than forcing a symmetric bow.
export function estimatePageMesh(gray:Uint8Array,w:number,h:number):PageMesh|undefined {
  if(w<200||h<300||gray.length!==w*h)return;
  const centers=Array.from({length:9},(_,i)=>.10+i*.10);
  const profiles=centers.map(center=>{
    const out=new Float32Array(h),cx=Math.round(center*(w-1)),radius=Math.max(2,Math.round(w*.012));
    for(let y=3;y<h-3;y++){
      let sum=0;
      for(let x=cx-radius;x<=cx+radius;x++){
        const p=gray[y*w+x];
        // Require contrast on BOTH sides of a stroke to avoid mistaking
        // a hard device shadow step for a horizontal printed line.
        sum+=Math.max(0,Math.min(gray[(y-3)*w+x],gray[(y+3)*w+x])-p-2);
      }
      out[y]=sum/(2*radius+1);
    }
    return out;
  });
  const maxShift=Math.ceil(h*.04);
  const fit=(center:number):MeshCurve|undefined=>{
    const bounds=[center-.13,center,center+.13].map(x=>Math.round(x*h));
    const tables:Float32Array[][]=[];
    for(let band=0;band<2;band++){
      const lo=bounds[band],hi=bounds[band+1];
      let peaks=0;const a=profiles[4];
      for(let y=lo+1;y<hi-1;y++)if(a[y]>2.5&&a[y]>=a[y-1]&&a[y]>a[y+1])peaks++;
      if(peaks<3)return;
      tables.push(profiles.map((p,i)=>{
        const v=new Float32Array(2*maxShift+1);
        if(i!==4)for(let d=-maxShift;d<=maxShift;d++)v[d+maxShift]=similarity(a,p,d,lo,hi);
        return v;
      }));
    }
    const score=(q:MeshCurve,band:number)=>{
      let sum=0;
      for(let i=0;i<9;i++){
        if(i===4)continue;
        const t=centers[i]-.5,d=h*(q.linear*t+q.bow*t*t+q.cubic*t*t*t),low=Math.floor(d),f=d-low;
        if(low < -maxShift||low>=maxShift)return 0;
        const tab=tables[band][i];
        sum+=(1-f)*tab[low+maxShift]+f*tab[low+maxShift+1];
      }
      return sum/8;
    };
    const baseline=[score(zeroCurve(),0),score(zeroCurve(),1)];
    let best=zeroCurve(),bestValue=(baseline[0]+baseline[1])/2;
    const evaluate=(linear:number,bow:number,cubic:number)=>{
      const q={linear,bow,cubic};
      for(const t of [-.5,-.25,.25,.5])if(Math.abs(linear*t+bow*t*t+cubic*t*t*t)>.033)return;
      const a=score(q,0),b=score(q,1);
      // Prefer the least correction among near-identical fits.
      const value=(a+b)/2-.06*Math.abs(linear)-.04*Math.abs(bow)-.04*Math.abs(cubic);
      if(value>bestValue){best=q;bestValue=value;}
    };
    for(let l=-.04;l<=.0401;l+=.008)for(let b=-.12;b<=.1201;b+=.015)for(let c=-.16;c<=.1601;c+=.04)evaluate(l,b,c);
    const coarse=best;
    for(let l=coarse.linear-.008;l<=coarse.linear+.0081;l+=.004)
      for(let b=coarse.bow-.015;b<=coarse.bow+.0151;b+=.005)
        for(let c=coarse.cubic-.04;c<=coarse.cubic+.0401;c+=.02)evaluate(l,b,c);
    const a=score(best,0),b=score(best,1);
    if(a<.49||b<.49||a-baseline[0]<.045||b-baseline[1]<.045||
       (a+b-baseline[0]-baseline[1])/2<.07||
       h*(Math.abs(best.bow)*.16+Math.abs(best.cubic)*.064)<2)return;
    return best;
  };
  const regions=[.22,.5,.78].map(fit);
  // Require two regions of evidence, with no abrupt jumps in the warp.
  if(regions.filter(Boolean).length>=2){
    const rows=regions.map(q=>q??zeroCurve()) as PageMesh;
    let safe=true;
    for(let i=1;i<3;i++)for(const t of [-.5,-.25,.25,.5]){
      const at=(q:MeshCurve)=>q.linear*t+q.bow*t*t+q.cubic*t*t*t;
      if(Math.abs(at(rows[i])-at(rows[i-1]))>.033)safe=false;
    }
    if(safe)return rows;
  }
  const global=estimatePageCurve(gray,w,h);
  if(global){const q={...global,cubic:0};return [q,q,q];}
}
