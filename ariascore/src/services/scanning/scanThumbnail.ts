import { File } from "expo-file-system";
import { Skia, ImageFormat } from "@shopify/react-native-skia";
import { defaultScanFilterStrength, scanFilterMatrix, usesShadowCorrection, type ScanFilter } from "../images/colorFilters";
import { neutralizeJpegOrientation, pageRotation } from "./scanImage";

import {fullCrop,type CropQuad} from "./cropGeometry";
import {renderCropPreview} from "./scanCropRenderer";

export type ScanThumbnailResult = { uri:string; rotation:number };
export const MAX_THUMBNAIL_EDGE=480;
export function thumbnailDimensions(width:number,height:number,maxEdge=MAX_THUMBNAIL_EDGE) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error("Invalid image dimensions");
  const scale=Math.min(1,maxEdge/Math.max(width,height));
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function thumbnailFilter(filter:ScanFilter="original",intensity?:number) {
  const strength=intensity??defaultScanFilterStrength(filter);
  return {filter,strength,processed:filter!=="original"&&(filter!=="enhanced"||strength>0)};
}

// The preview surface and encoded output are small. Decode only one source at
// a time and release the full-size image immediately; do not rewrite originals.
async function renderScanThumbnail(uri:string,filter:ScanFilter,strength:number,maxEdge:number):Promise<ScanThumbnailResult> {
  const bytes=await new File(uri.startsWith("/")?"file://"+uri:uri).bytes();
  const rotation=pageRotation(neutralizeJpegOrientation(bytes),0);
  const data=Skia.Data.fromBytes(bytes);
  let image:ReturnType<typeof Skia.Image.MakeImageFromEncoded>=null;
  try {
    image=Skia.Image.MakeImageFromEncoded(data);
    if(!image)throw new Error("Unable to decode thumbnail");
    const sourceWidth=image.width(),sourceHeight=image.height();
    if(sourceWidth*sourceHeight>20_000_000)throw new Error("Image too large to filter");
    const {width,height}=thumbnailDimensions(sourceWidth,sourceHeight,maxEdge);
    const surface=Skia.Surface.Make(width,height);
    if(!surface)throw new Error("Unable to create thumbnail surface");
    try {
      const paint=Skia.Paint();
      try {
        const colorFilter=Skia.ColorFilter.MakeMatrix(scanFilterMatrix(filter,strength));
        try {
          paint.setColorFilter(colorFilter);
          const canvas=surface.getCanvas();
          canvas.clear(Skia.Color("white"));
          canvas.drawImageRect(image,{x:0,y:0,width:sourceWidth,height:sourceHeight},{x:0,y:0,width,height},paint);
          const snapshot=surface.makeImageSnapshot();
          try {
            const encoded=snapshot.encodeToBase64(ImageFormat.JPEG,88);
            if(!encoded)throw new Error("Unable to encode thumbnail");
            return {uri:"data:image/jpeg;base64,"+encoded,rotation};
          } finally { snapshot.dispose(); }
        } finally { colorFilter.dispose(); }
      } finally { paint.dispose(); }
    } finally { surface.dispose(); }
  } finally { image?.dispose(); data.dispose(); }
}

let queue:Promise<unknown>=Promise.resolve();
export function enqueueScanThumbnail(uri:string,filter:ScanFilter,strength:number,cancelled:()=>boolean,crop?:CropQuad,maxEdge=MAX_THUMBNAIL_EDGE) {
  const job=queue.then(()=>cancelled()?undefined:(crop||usesShadowCorrection(filter))?renderCropPreview(uri,crop??fullCrop(),filter,strength,maxEdge):renderScanThumbnail(uri,filter,strength,maxEdge));
  queue=job.catch(()=>undefined);
  return job;
}
