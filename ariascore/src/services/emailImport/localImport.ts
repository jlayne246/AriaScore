import { File } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import { randomUUID } from "expo-crypto";
import { getDatabase } from "../../../utils/database";
import { clearCachedCatalogue } from "../../../utils/library/cache";
import AriaScorePdfRenderer from "../../../native/AriaScorePdfRenderer";
import { fingerprintFile } from "../cloud/drive/expoMedia";
import { requestAutomaticSync } from "../cloud/drive/liveLibrary";
import { deliverEmailImport, type EmailImportClient,type EmailImportItem } from "./client";

let busy=false;
export async function importEmailPdf(client:EmailImportClient,item:EmailImportItem){
  if(busy)throw new Error("Another email import is running.");
  busy=true;
  let inserted=false;
  try{
    await deliverEmailImport(client,item,async(bytes,file)=>{
      if(!FS.cacheDirectory||!FS.documentDirectory)throw new Error("Device storage unavailable.");
      const dir=FS.documentDirectory+"scores/";
      const dest=dir+"email-"+file.id+".pdf";
      const temp=FS.cacheDirectory+"email-"+randomUUID()+".pdf";
      await FS.makeDirectoryAsync(dir,{intermediates:true});
      try{
        const scratch=new File(temp);
        scratch.create();
        // SDK 58 writes asynchronously. Hash only after all bytes are on disk.
        await scratch.write(bytes);
        const actual=await fingerprintFile(temp);
        if(actual.sha256!==file.id||actual.bytes!==file.bytes)throw new Error("PDF checksum mismatch. Import retained on server.");
        if(await AriaScorePdfRenderer.getPageCount(temp)<1)throw new Error("PDF cannot be opened.");
        const existing=await FS.getInfoAsync(dest);
        if(existing.exists){
          const saved=await fingerprintFile(dest);
          if(saved.sha256!==file.id||saved.bytes!==file.bytes)throw new Error("Existing local file differs; import retained.");
        }else await FS.moveAsync({from:temp,to:dest});
        const db=await getDatabase();
        await db.withExclusiveTransactionAsync(async tx=>{
          if(await tx.getFirstAsync("SELECT id FROM music WHERE uri = ? LIMIT 1",dest))return;
          const title=file.name.replace(/\.pdf$/i,"").trim()||"Email import";
          const now=new Date().toISOString();
          await tx.runAsync("INSERT INTO music(title,uri,original_filename,created_at,updated_at) VALUES (?,?,?,?,?)",title,dest,file.name,now,now);
          inserted=true;
        });
        clearCachedCatalogue();
        requestAutomaticSync();
      }finally{await FS.deleteAsync(temp,{idempotent:true});}
    });
    return inserted;
  }finally{busy=false;}
}
