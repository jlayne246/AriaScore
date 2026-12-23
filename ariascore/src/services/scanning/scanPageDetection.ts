import {Skia,AlphaType,ColorType} from "@shopify/react-native-skia";
import type {CameraRef} from "react-native-vision-camera";
import {File} from "expo-file-system";
import {detectPage,DETECTION_EDGE,rgbaToGray,rotateGray,captureLighting,type CaptureLighting} from "./pageDetection";
import {neutralizeJpegOrientation,pageRotation} from "./scanImage";
import {pageSignature,type PageSignature} from "./autoCapture";
import type {CropQuad} from "./cropGeometry";

function sizes(w:number,h:number,max:number) {
  const factor=Math.min(1,max/Math.max(w,h));
  return {width:Math.max(1,Math.round(w*factor)),height:Math.max(1,Math.round(h*factor))};
}
// PreviewView.bitmap is the rendered view, including its contain transform.
// Never reuse this quad as photo coordinates: still capture may differ in FOV.
export async function detectPreviewPage(camera:CameraRef,viewportRatio:number,includeSignature=false):Promise<{quad?:CropQuad;lighting:CaptureLighting;signature?:PageSignature}> {
  const image=await camera.takeSnapshot();
  try {
    if(Math.abs(Math.log((image.width/image.height)/viewportRatio))>.10)throw new Error("Preview snapshot is not aligned with the view.");
    const {width,height}=sizes(image.width,image.height,DETECTION_EDGE);
    const resized=width!==image.width||height!==image.height;
    const small=resized?await image.resizeAsync(width,height):image;
    try {
      const raw=await small.toRawPixelDataAsync(false);
      const gray=rgbaToGray(new Uint8Array(raw.buffer),raw.width,raw.height,raw.pixelFormat);
      if(!gray)throw new Error("Unsupported preview pixel format.");
      const quad=detectPage(gray)?.quad;
      return {quad,lighting:captureLighting(gray,quad),signature:quad&&includeSignature?pageSignature(gray,quad):undefined};
    } finally {if(resized)small.dispose();}
  } finally {image.dispose();}
}
// Re-detect directly on the still photo, with its own aspect ratio and EXIF.
// Read only a bounded analysis surface, never mutate the original file.
export async function detectCapturedPage(uri:string):Promise<CropQuad|undefined> {
  const bytes=await new File(uri.startsWith("/")?"file://"+uri:uri).bytes();
  const rotation=pageRotation(neutralizeJpegOrientation(bytes),0);
  const data=Skia.Data.fromBytes(bytes);
  let image:ReturnType<typeof Skia.Image.MakeImageFromEncoded>=null;
  try{
    image=Skia.Image.MakeImageFromEncoded(data);
    if(!image||image.width()*image.height()>20_000_000)return;
    // Refine the captured page independently at higher resolution; cap the
    // analysis surface to the detector’s fixed pixel budget.
    const edge=Math.min(640,Math.floor(Math.sqrt(280_000*Math.max(image.width(),image.height())/Math.min(image.width(),image.height()))));
    const {width,height}=sizes(image.width(),image.height(),edge);
    const surface=Skia.Surface.Make(width,height);
    if(!surface)return;
    try {
      const canvas=surface.getCanvas();
      canvas.clear(Skia.Color("white"));
      const paint=Skia.Paint();
      try {canvas.drawImageRect(image,{x:0,y:0,width:image.width(),height:image.height()},{x:0,y:0,width,height},paint);}
      finally {paint.dispose();}
      const snapshot=surface.makeImageSnapshot();
      try{
        const raw=snapshot.readPixels(0,0,{width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul});
        if(!(raw instanceof Uint8Array))return;
        const gray=rgbaToGray(raw,width,height,"RGBA");
        return gray?detectPage(rotateGray(gray,rotation))?.quad:undefined;
      }finally{snapshot.dispose();}
    }finally{surface.dispose();}
  }finally{image?.dispose();data.dispose();}
}

