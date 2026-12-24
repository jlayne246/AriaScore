import {Skia,AlphaType,ColorType,TileMode,FilterMode,MipmapMode,type SkShader} from "@shopify/react-native-skia";
import {edgeCleanupMask,estimatePageMesh} from "./pageFinishing";

const finishSource=`
uniform shader source;
uniform shader mask;
uniform float2 size;
uniform float2 analysisSize;
uniform float3 topCurve;
uniform float3 middleCurve;
uniform float3 bottomCurve;
half4 main(float2 p) {
  float2 uv=p/size;
  float t=uv.x-0.5;
  // Keep the very top and bottom anchored to avoid losing margins.
  float taper=smoothstep(0.0,0.09,uv.y)*smoothstep(0.0,0.09,1.0-uv.y);
  float3 curve = uv.y < 0.5
    ? mix(topCurve,middleCurve,smoothstep(0.22,0.5,uv.y))
    : mix(middleCurve,bottomCurve,smoothstep(0.5,0.78,uv.y));
  uv.y+=taper*dot(curve,float3(t,t*t,t*t*t));
  half4 c=source.eval(uv*size);
  float clean=smoothstep(0.16,0.85,float(mask.eval(uv*analysisSize).r));
  return mix(c,half4(1.0),clean);
}
`;

// Sample only a bounded, already rectified page. Reuse the same map and
// normalized warp at thumbnail, review and full PDF resolution.
export function withPageFinishing<T>(analysis:SkShader,source:SkShader,aw:number,ah:number,w:number,h:number,shadow:SkShader,sw:number,sh:number,draw:(analysis:SkShader,source:SkShader)=>T):T {
  const surface=Skia.Surface.Make(aw,ah);
  if(!surface)return draw(shadow,source);
  let gray:Uint8Array|undefined;
  try {
    const paint=Skia.Paint();
    try{
      paint.setShader(analysis);
      const canvas=surface.getCanvas();
      canvas.clear(Skia.Color("white"));
      canvas.drawRect({x:0,y:0,width:aw,height:ah},paint);
      const snapshot=surface.makeImageSnapshot();
      try{
        const pixels=snapshot.readPixels(0,0,{width:aw,height:ah,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul});
        if(pixels instanceof Uint8Array&&pixels.length===aw*ah*4){
          gray=new Uint8Array(aw*ah);
          for(let i=0;i<gray.length;i++)gray[i]=Math.round(.2126*pixels[i*4]+.7152*pixels[i*4+1]+.0722*pixels[i*4+2]);
        }
      }finally{snapshot.dispose();}
    }finally{paint.dispose();}
  }finally{surface.dispose();}
  if(!gray)return draw(shadow,source);
  const mask=edgeCleanupMask(gray,aw,ah),mesh=estimatePageMesh(gray,aw,ah);
  if(!mesh&&!mask.some(Boolean))return draw(shadow,source);
  const curves=mesh?mesh.flatMap(q=>[q.linear,q.bow,q.cubic]):Array(9).fill(0);
  const rgba=new Uint8Array(mask.length*4);
  for(let i=0;i<mask.length;i++){rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=mask[i];rgba[i*4+3]=255;}
  const data=Skia.Data.fromBytes(rgba);
  try{
    const image=Skia.Image.MakeImage({width:aw,height:ah,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,aw*4);
    if(!image)return draw(shadow,source);
    try{
      const maskShader=image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None);
      try{
        const effect=Skia.RuntimeEffect.Make(finishSource);
        if(!effect)return draw(shadow,source);
        try{
          const full=effect.makeShaderWithChildren([w,h,aw,ah,...curves],[source,maskShader]);
          try{
            const small=effect.makeShaderWithChildren([sw,sh,aw,ah,...curves],[shadow,maskShader]);
            try{return draw(small,full);}finally{small.dispose();}
          }finally{full.dispose();}
        }finally{effect.dispose();}
      }finally{maskShader.dispose();}
    }finally{image.dispose();}
  }finally{data.dispose();}
}

