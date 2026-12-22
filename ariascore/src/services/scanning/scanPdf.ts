import { PDFDocument, degrees } from "pdf-lib";
import { File, Paths } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import { importPdfFromUri } from "../../../utils/fileUtils";

export const MAX_SCAN_PAGES = 15;
export const MAX_SCAN_BYTES = 45 * 1024 * 1024;
export type ScanPage = { uri: string; rotation: number; size: number };

import { jpegOrientation, pageRotation } from "./scanImage";

export async function inspectScanPage(uri: string): Promise<ScanPage> {
  const info = await FS.getInfoAsync(uri);
  if (!info.exists || !info.size || info.size > MAX_SCAN_BYTES) throw new Error("Image is missing or too large.");
  return {uri, rotation:0, size:info.size};
}
export async function createScannedScore(pages: ScanPage[], title: string, onProgress: (message:string)=>void) {
  if (!pages.length || pages.length > MAX_SCAN_PAGES || pages.reduce((n,p)=>n+p.size,0)>MAX_SCAN_BYTES)
    throw new Error("Use 1–15 pages and at most 45 MB of source images.");
  const pdf = await PDFDocument.create();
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
    }
    const image = jpeg ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
    const scale=842/Math.max(image.width,image.height);
    const width=image.width*scale, height=image.height*scale;
    const output=pdf.addPage([width,height]);
    output.drawImage(image,{x:0,y:0,width,height});
    output.setRotation(degrees(pageRotation(jpeg?jpegOrientation(bytes):1,page.rotation)));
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
