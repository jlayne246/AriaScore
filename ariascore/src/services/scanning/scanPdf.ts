import { PDFDocument, degrees } from "pdf-lib";
import { File, Paths } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import { importPdfFromUri } from "../../../utils/fileUtils";

export const MAX_SCAN_PAGES = 100;
export const MAX_SCAN_BYTES = 100 * 1024 * 1024;
export const MAX_SCAN_PNG_PIXELS = 120_000_000;
export const SCAN_LIMIT_MESSAGE = "Use up to 100 pages and 100 MB of source images per score.";
import type { ScanFilter } from "../images/colorFilters";
import type { CropQuad } from "./cropGeometry";
import { renderScanCrop } from "./scanCropRenderer";
export type ScanPage = { uri: string; rotation: number; size: number; filter?: ScanFilter; intensity?: number; crop?: CropQuad };

import { jpegOrientation, pageRotation } from "./scanImage";
import { renderScanFilter } from "./scanFilterRenderer";

export function validateScanBatch(pages: ScanPage[]) {
  if (pages.length > MAX_SCAN_PAGES || pages.reduce((n,p)=>n+p.size,0)>MAX_SCAN_BYTES)
    throw new Error(SCAN_LIMIT_MESSAGE);
}

export async function inspectScanPage(uri: string): Promise<ScanPage> {
  const info = await FS.getInfoAsync(uri);
  if (!info.exists || !info.size || info.size > MAX_SCAN_BYTES) throw new Error("Image is missing or too large.");
  return {uri, rotation:0, size:info.size};
}
export async function createScannedScore(pages: ScanPage[], title: string, onProgress: (message:string)=>void) {
  if (!pages.length) throw new Error("Add at least one page.");
  validateScanBatch(pages);
  const pdf = await PDFDocument.create();
  let pngPixels = 0;
  for (const [i,page] of pages.entries()) {
    onProgress("Preparing page "+(i+1)+" of "+pages.length+"…");
    const bytes = await new File(page.uri).bytes();
    const jpeg=bytes[0]===255 && bytes[1]===216;
    const png=bytes[0]===137 && bytes[1]===80 && bytes[2]===78 && bytes[3]===71;
    if (!jpeg && !png) throw new Error("Page "+(i+1)+" is not a JPEG or PNG.");
    if (png) {
      if (bytes.length < 24) throw new Error("Invalid PNG on page "+(i+1)+".");
      const header = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      const pixels=header.getUint32(16)*header.getUint32(20);
      if (!pixels || pixels>20_000_000) throw new Error("PNG page "+(i+1)+" is too large; use a smaller JPEG or PNG.");
      pngPixels += pixels;
      if (pngPixels > MAX_SCAN_PNG_PIXELS) throw new Error("This batch contains too many high-resolution PNG pixels. Use JPEGs or divide the score into smaller batches.");
    }
    const rotation = pageRotation(page.crop ? 1 : jpeg ? jpegOrientation(bytes) : 1, page.rotation);
    const filter = page.filter ?? "original";
    const intensity = page.intensity ?? 1;
    let outputBytes: Uint8Array = bytes;
    if (page.crop) {
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      outputBytes = await renderScanCrop(bytes, jpeg, page.crop, filter, intensity);
    } else if (filter !== "original" && (filter !== "enhanced" || intensity > 0)) {
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      outputBytes = await renderScanFilter(bytes, jpeg, filter, intensity);
    }
    const image = jpeg ? await pdf.embedJpg(outputBytes) : await pdf.embedPng(outputBytes);
    const scale=842/Math.max(image.width,image.height);
    const width=image.width*scale, height=image.height*scale;
    const output=pdf.addPage([width,height]);
    output.drawImage(image,{x:0,y:0,width,height});
    output.setRotation(degrees(rotation));
    // Embed immediately so pdf-lib can release the decoded image before the next page.
    await image.embed();
    if (i % 3 === 0) await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  onProgress("Creating PDF…");
  const temporary=new File(Paths.cache,"scan-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".pdf");
  try {
    temporary.create();
    temporary.write(await pdf.save());
    return await importPdfFromUri(temporary.uri,(title.trim()||"Scanned score")+".pdf");
  } finally {
    await FS.deleteAsync(temporary.uri,{idempotent:true}).catch(()=>{});
  }
}
