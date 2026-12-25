import {Skia,AlphaType,ColorType} from "@shopify/react-native-skia";
import type {CameraRef} from "react-native-vision-camera";
import {File} from "expo-file-system";
import {detectPage,DETECTION_EDGE,rgbaToGray,rotateGray,captureLighting,similarQuads,type CaptureLighting,type GrayImage} from "./pageDetection";
import {neutralizeJpegOrientation,pageRotation} from "./scanImage";
import {pageSignature,type PageSignature} from "./autoCapture";
import type {CropQuad} from "./cropGeometry";
import {registerPreviewCrop,type PreviewEvidence} from "./captureRegistration";
import {assessFocus,type CaptureFocus} from "./captureQuality";

function sizes(w:number,h:number,max:number) {
  const factor=Math.min(1,max/Math.max(w,h));
  return {width:Math.max(1,Math.round(w*factor)),height:Math.max(1,Math.round(h*factor))};
}
// Keep the existing edge detector budget even when requesting a sharper
// fingerprint of faint handwriting. Area sampling avoids aliasing ruling.
function detectorSample(image:GrayImage,maxEdge=DETECTION_EDGE):GrayImage{
  const {width,height}=sizes(image.width,image.height,maxEdge);
  if(width===image.width&&height===image.height)return image;
  const pixels=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const l=Math.floor(x*image.width/width),r=Math.ceil((x+1)*image.width/width);
    const t=Math.floor(y*image.height/height),b=Math.ceil((y+1)*image.height/height);
    let sum=0,n=0;
    for(let yy=t;yy<b;yy++)for(let xx=l;xx<r;xx++){sum+=image.pixels[yy*image.width+xx];n++;}
    pixels[y*width+x]=Math.round(sum/n);
  }
  return {width,height,pixels};
}
// PreviewView.bitmap is the rendered view, including its contain transform.
// Never reuse this quad as photo coordinates: still capture may differ in FOV.
export async function detectPreviewPage(camera:CameraRef,viewportRatio:number,includeSignature=false):Promise<{quad?:CropQuad;lighting:CaptureLighting;signature?:PageSignature;evidence?:PreviewEvidence;focus:CaptureFocus}> {
  const image=await camera.takeSnapshot();
  try {
    if(Math.abs(Math.log((image.width/image.height)/viewportRatio))>.10)throw new Error("Preview snapshot is not aligned with the view.");
    const {width,height}=sizes(image.width,image.height,includeSignature?384:DETECTION_EDGE);
    const resized=width!==image.width||height!==image.height;
    const small=resized?await image.resizeAsync(width,height):image;
    try {
      const raw=await small.toRawPixelDataAsync(false);
      const gray=rgbaToGray(new Uint8Array(raw.buffer),raw.width,raw.height,raw.pixelFormat);
      if(!gray)throw new Error("Unsupported preview pixel format.");
      const detection=detectorSample(gray);
      const quad=detectPage(detection)?.quad;
      return {quad,lighting:captureLighting(detection,quad),signature:quad&&includeSignature?pageSignature(gray,quad):undefined,evidence:quad?{image:gray,quad}:undefined,focus:includeSignature?assessFocus(gray,quad):"unknown"};
    } finally {if(resized)small.dispose();}
  } finally {image.dispose();}
}
// Re-detect directly on the still photo, with its own aspect ratio and EXIF.
// Read only a bounded analysis surface, never mutate the original file.
export async function detectCapturedPage(uri:string):Promise<CropQuad|undefined> {
  return (await analyzeCapturedPage(uri)).crop;
}
export async function analyzeCapturedPage(uri:string,evidence?:PreviewEvidence):Promise<{crop?:CropQuad;focus:CaptureFocus}> {
  const bytes=await new File(uri.startsWith("/")?"file://"+uri:uri).bytes();
  const rotation=pageRotation(neutralizeJpegOrientation(bytes),0);
  const data=Skia.Data.fromBytes(bytes);
  let image:ReturnType<typeof Skia.Image.MakeImageFromEncoded>=null;
  try{
    image=Skia.Image.MakeImageFromEncoded(data);
    if(!image||image.width()*image.height()>20_000_000)return {focus:"unknown"};
    // Refine the captured page independently at higher resolution; cap the
    // analysis surface to the detector’s fixed pixel budget.
    const edge=Math.min(640,Math.floor(Math.sqrt(280_000*Math.max(image.width(),image.height())/Math.min(image.width(),image.height()))));
    const {width,height}=sizes(image.width(),image.height(),edge);
    const surface=Skia.Surface.Make(width,height);
    if(!surface)return {focus:"unknown"};
    try {
      const canvas=surface.getCanvas();
      canvas.clear(Skia.Color("white"));
      const paint=Skia.Paint();
      try {canvas.drawImageRect(image,{x:0,y:0,width:image.width(),height:image.height()},{x:0,y:0,width,height},paint);}
      finally {paint.dispose();}
      const snapshot=surface.makeImageSnapshot();
      try{
        const raw=snapshot.readPixels(0,0,{width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul});
        if(!(raw instanceof Uint8Array))return {focus:"unknown"};
        const gray=rgbaToGray(raw,width,height,"RGBA");
        if(!gray)return {focus:"unknown"};
        const upright=rotateGray(gray,rotation);
        const high=detectPage(upright)?.quad;
        const registered=evidence?registerPreviewCrop(evidence,upright):undefined;
        const low=(!high||(registered&&!similarQuads(high,registered,.055)))?detectPage(detectorSample(upright))?.quad:undefined;
        const crop=registered?([high,low].find(q=>q&&similarQuads(q,registered,.055))??registered):(high??low);
        return {crop,focus:assessFocus(detectorSample(upright,384),crop)};
      }finally{snapshot.dispose();}
    }finally{surface.dispose();}
  }finally{image?.dispose();data.dispose();}
}



