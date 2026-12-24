import {Skia,AlphaType,ColorType,TileMode,FilterMode,MipmapMode,type SkShader} from "@shopify/react-native-skia";
import {estimateBlackWhiteBackground,PAPER_MIN_LEVEL,PAPER_TARGET_LEVEL,BW_MIN_PAPER_LEVEL,BW_WHITE_POINT} from "./shadowCorrection";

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
uniform float blackWhiteStrength;
uniform float bwMinPaper;
uniform float bwWhitePoint;
half4 main(float2 p) {
  half4 c = source.eval(p);
  float3 rgb = float3(c.rgb) + float3(1.0 - c.a);
  float y = dot(rgb, float3(0.2126, 0.7152, 0.0722));
  float bg = float(paper.eval(p / outputSize * paperSize).r);
  if (blackWhiteStrength >= 0.0) {
    float t = clamp(blackWhiteStrength, 0.0, 1.0);
    float cleanedPaper = min(1.0, y / max(bg, bwMinPaper) / bwWhitePoint);
    float black = 0.10 + 0.36 * t;
    float clean = pow(clamp((cleanedPaper - black) / (1.0 - black), 0.0, 1.0), 1.0 + 1.6 * t);
    return half4(half3(clean), 1.0);
  }
  float corrected = clamp(max(y, y / max(bg, minPaper) * targetPaper), 0.0, 1.0);
  float adjusted = mix(y, corrected, strength);
  if (preserveColor > 0.5) {
    float gain = y > 0.001 ? adjusted / y : 1.0;
    return half4(half3(clamp(rgb * gain, 0.0, 1.0)), 1.0);
  }
  return half4(half3(adjusted), 1.0);
}
`;

export function withShadowCorrection<T>(analysis:SkShader,source:SkShader,aw:number,ah:number,width:number,height:number,strength:number,preserveColor:boolean,blackWhiteStrength:number|undefined,draw:(shader:SkShader)=>T):T {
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
        if(pixels.length!==aw*ah*4)throw new Error("Invalid illumination analysis.");
        // Match the shader's luminance coefficients, especially for aged
        // yellow paper and photographs with a warm lighting cast.
        gray=new Uint8Array(aw*ah);
        for(let i=0;i<gray.length;i++){
          const j=i*4;
          gray[i]=Math.round(.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2]);
        }
      }finally{snapshot.dispose();}
    }finally{paint.dispose();}
  }finally{sample.dispose();}
  // All cleaned presets benefit from the locally supported paper map.
  // The contrast curve remains independently specific to each preset.
  const background=estimateBlackWhiteBackground(gray,aw,ah);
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
          const corrected=effect.makeShaderWithChildren([width,height,aw,ah,PAPER_MIN_LEVEL,PAPER_TARGET_LEVEL,Math.max(0,Math.min(1,strength)),preserveColor?1:0,blackWhiteStrength===undefined?-1:Number.isFinite(blackWhiteStrength)?Math.max(0,Math.min(1,blackWhiteStrength)):1,BW_MIN_PAPER_LEVEL,BW_WHITE_POINT],[source,paper]);
          try{return draw(corrected);}finally{corrected.dispose();}
        }finally{effect.dispose();}
      }finally{paper.dispose();}
    }finally{image.dispose();}
  }finally{data.dispose();}
}


