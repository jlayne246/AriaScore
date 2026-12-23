import {Skia,AlphaType,ColorType,TileMode,FilterMode,MipmapMode,type SkShader} from "@shopify/react-native-skia";
import {rgbaToGray} from "./pageDetection";
import {estimatePaperBackground,PAPER_MIN_LEVEL,PAPER_TARGET_LEVEL} from "./shadowCorrection";

// The low-resolution background is generated in the final page's coordinates
// (after perspective correction) so desk pixels outside the crop do not
// influence the paper estimate. The final ink is sampled at full resolution.
const sourceCode=`
uniform shader source;
uniform shader paper;
uniform float2 outputSize;
uniform float2 paperSize;
uniform float minPaper;
uniform float targetPaper;
uniform float strength;
uniform float preserveColor;
half4 main(float2 p) {
  half4 c = source.eval(p);
  float3 rgb = float3(c.rgb) + float3(1.0 - c.a);
  float y = dot(rgb, float3(0.2126, 0.7152, 0.0722));
  float bg = float(paper.eval(p / outputSize * paperSize).r);
  float corrected = clamp(max(y, y / max(bg, minPaper) * targetPaper), 0.0, 1.0);
  float adjusted = mix(y, corrected, strength);
  if (preserveColor > 0.5) {
    float gain = y > 0.001 ? adjusted / y : 1.0;
    return half4(half3(clamp(rgb * gain, 0.0, 1.0)), 1.0);
  }
  return half4(half3(adjusted), 1.0);
}
`;

export function withShadowCorrection<T>(analysis:SkShader,source:SkShader,aw:number,ah:number,width:number,height:number,strength:number,preserveColor:boolean,draw:(shader:SkShader)=>T):T {
  const sample=Skia.Surface.Make(aw,ah);
  if(!sample)throw new Error("Unable to estimate page illumination.");
  let gray:Uint8Array;
  try{
    const paint=Skia.Paint();
    try{
      paint.setShader(analysis);
      const canvas=sample.getCanvas();
      canvas.clear(Skia.Color("white"));
      canvas.drawRect({x:0,y:0,width:aw,height:ah},paint);
      const snapshot=sample.makeImageSnapshot();
      try{
        const pixels=snapshot.readPixels(0,0,{width:aw,height:ah,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul});
        if(!(pixels instanceof Uint8Array))throw new Error("Unable to read page illumination.");
        const image=rgbaToGray(pixels,aw,ah,"RGBA");
        if(!image)throw new Error("Invalid illumination analysis.");
        gray=image.pixels;
      }finally{snapshot.dispose();}
    }finally{paint.dispose();}
  }finally{sample.dispose();}
  const background=estimatePaperBackground(gray,aw,ah);
  const rgba=new Uint8Array(background.length*4);
  for(let i=0;i<background.length;i++){rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=background[i];rgba[i*4+3]=255;}
  const data=Skia.Data.fromBytes(rgba);
  try{
    const image=Skia.Image.MakeImage({width:aw,height:ah,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,aw*4);
    if(!image)throw new Error("Unable to create illumination map.");
    try{
      const paper=image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None);
      try{
        const effect=Skia.RuntimeEffect.Make(sourceCode);
        if(!effect)throw new Error("Shadow correction is unavailable.");
        try{
          const corrected=effect.makeShaderWithChildren([width,height,aw,ah,PAPER_MIN_LEVEL,PAPER_TARGET_LEVEL,Math.max(0,Math.min(1,strength)),preserveColor?1:0],[source,paper]);
          try{return draw(corrected);}finally{corrected.dispose();}
        }finally{effect.dispose();}
      }finally{paper.dispose();}
    }finally{image.dispose();}
  }finally{data.dispose();}
}
