import {Skia, ImageFormat, TileMode, FilterMode, MipmapMode} from "@shopify/react-native-skia";
import {File} from "expo-file-system";
import {neutralizeJpegOrientation,pageRotation} from "./scanImage";
import {cropDimensions,cropHomography,uprightSize,type CropQuad} from "./cropGeometry";
import {withShadowCorrection} from "./scanShadowShader";
import {SHADOW_ANALYSIS_EDGE} from "./shadowCorrection";
import {FINISH_ANALYSIS_EDGE} from "./pageFinishing";
import {withPageFinishing} from "./scanPageFinishing";
import type {SkShader} from "@shopify/react-native-skia";
import {scanFilterMatrix,usesShadowCorrection,type ScanFilter} from "../images/colorFilters";

const sourceUri=(uri:string)=>uri.startsWith("/")?"file://"+uri:uri;
export async function scanCropImageSize(uri:string) {
  const bytes=await new File(sourceUri(uri)).bytes();
  const rotation=pageRotation(neutralizeJpegOrientation(bytes),0);
  const data=Skia.Data.fromBytes(bytes);
  let image:ReturnType<typeof Skia.Image.MakeImageFromEncoded>=null;
  try {
    image=Skia.Image.MakeImageFromEncoded(data);
    if(!image)throw new Error("Unable to open this photograph.");
    if(image.width()*image.height()>20_000_000)throw new Error("This photograph is too large to crop. Use a smaller image.");
    return uprightSize(image.width(),image.height(),rotation);
  } finally {image?.dispose();data.dispose();}
}
const shaderSource=`
uniform shader source;
uniform float3 rowX;
uniform float3 rowY;
uniform float3 rowW;
uniform float4 sizes;
uniform float orientation;
half4 main(float2 p) {
  float3 uv = float3(p / sizes.xy, 1.0);
  float w = dot(rowW, uv);
  float2 q = float2(dot(rowX, uv), dot(rowY, uv)) / w;
  if (orientation == 90.0) q = float2(q.y, 1.0-q.x);
  else if (orientation == 180.0) q = 1.0-q;
  else if (orientation == 270.0) q = float2(1.0-q.y,q.x);
  return source.eval(q * sizes.zw);
}
`;
// Both previews and PDFs share the exact same warp and colour pipeline.
async function withCroppedImage<T>(bytes:Uint8Array,quad:CropQuad,filter:ScanFilter,strength:number,maxEdge:number,encode:(image:NonNullable<ReturnType<typeof Skia.Image.MakeImageFromEncoded>>)=>T):Promise<T> {
  const rotation=pageRotation(neutralizeJpegOrientation(bytes),0);
  const data=Skia.Data.fromBytes(bytes);
  let image:ReturnType<typeof Skia.Image.MakeImageFromEncoded>=null;
  try {
    image=Skia.Image.MakeImageFromEncoded(data);
    if(!image)throw new Error("Unable to decode this page.");
    const rw=image.width(),rh=image.height();
    if(rw*rh>20_000_000)throw new Error("This photograph is too large to crop. Use a smaller image.");
    const size=uprightSize(rw,rh,rotation);
    const {width,height}=cropDimensions(quad,size.width,size.height,maxEdge);
    const surface=Skia.Surface.Make(width,height);
    if(!surface)throw new Error("Insufficient memory to crop this page.");
    try {
      const effect=Skia.RuntimeEffect.Make(shaderSource);
      if(!effect)throw new Error("Perspective correction is unavailable on this device.");
      try {
        const child=image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None);
        try {
          const homography=cropHomography(quad);
          const shader=effect.makeShaderWithChildren([...homography,width,height,rw,rh,rotation],[child]);
          try {
            const draw=(source:SkShader)=>{
              const paint=Skia.Paint();
              try {
                paint.setShader(source);
                const color=Skia.ColorFilter.MakeMatrix(scanFilterMatrix(filter==="blackWhite"?"original":filter,strength));
                try {
                  paint.setColorFilter(color);
                  const canvas=surface.getCanvas();
                  canvas.clear(Skia.Color("white"));
                  canvas.drawRect({x:0,y:0,width,height},paint);
                  const snapshot=surface.makeImageSnapshot();
                  try {return encode(snapshot);} finally {snapshot.dispose();}
                } finally {color.dispose();}
              } finally {paint.dispose();}
            };
            if(usesShadowCorrection(filter)){
              const finish=filter==="blackWhite"||filter==="music"||filter==="shadows";
              const analysis=cropDimensions(quad,size.width,size.height,SHADOW_ANALYSIS_EDGE);
              const analysisShader=effect.makeShaderWithChildren([...homography,analysis.width,analysis.height,rw,rh,rotation],[child]);
              try{
                const correct=(small:SkShader,full:SkShader)=>withShadowCorrection(small,full,analysis.width,analysis.height,width,height,filter==="shadows"?strength:1,filter==="shadows",filter==="blackWhite"?strength:undefined,draw);
                if(!finish)return correct(analysisShader,shader);
                const geometry=cropDimensions(quad,size.width,size.height,FINISH_ANALYSIS_EDGE);
                const geometryShader=effect.makeShaderWithChildren([...homography,geometry.width,geometry.height,rw,rh,rotation],[child]);
                try{
                  return withPageFinishing(geometryShader,shader,geometry.width,geometry.height,width,height,analysisShader,analysis.width,analysis.height,correct);
                }finally{geometryShader.dispose();}
              }finally{analysisShader.dispose();}
            }
            return draw(shader);
          } finally {shader.dispose();}
        } finally {child.dispose();}
      } finally {effect.dispose();}
    } finally {surface.dispose();}
  } finally {image?.dispose();data.dispose();}
}
export function renderScanCrop(bytes:Uint8Array,jpeg:boolean,quad:CropQuad,filter:ScanFilter,strength:number) {
  return withCroppedImage(bytes,quad,filter,strength,Infinity,image=>{
    const result=image.encodeToBytes(jpeg?ImageFormat.JPEG:ImageFormat.PNG,96);
    if(!result.length)throw new Error("Unable to encode cropped page.");
    return result;
  });
}
export async function renderCropPreview(uri:string,quad:CropQuad,filter:ScanFilter,strength:number,maxEdge:number) {
  const bytes=await new File(sourceUri(uri)).bytes();
  return withCroppedImage(bytes,quad,filter,strength,maxEdge,image=>{
    const encoded=image.encodeToBase64(ImageFormat.JPEG,92);
    if(!encoded)throw new Error("Unable to display cropped page.");
    return {uri:"data:image/jpeg;base64,"+encoded,rotation:0};
  });
}


