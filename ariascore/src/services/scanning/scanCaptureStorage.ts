import * as FS from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";

// Keep a unique immutable cache file for each capture before the camera is
// allowed to take another photo. Never rely on a native output's lifecycle.
export async function preserveScanCapture(sourceUri:string):Promise<string> {
  if(!FS.cacheDirectory)throw new Error("Scanner cache unavailable.");
  const uri=FS.cacheDirectory+"scan-page-"+Crypto.randomUUID()+".jpg";
  try {
    await FS.copyAsync({from:sourceUri,to:uri});
    return uri;
  }catch(e){
    await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
    throw e;
  }
}
