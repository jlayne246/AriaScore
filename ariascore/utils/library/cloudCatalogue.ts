import type { MusicItemWithAllData } from "../../types";
import type { CloudView, CloudCatalogueItem } from "../../src/services/cloud/drive/liveLibrary";

export type CloudAvailability = "all"|"on-device"|"cloud-only";
export interface LibraryCloudInfo {
  cloudId:string;
  remote?:CloudCatalogueItem;
  state:"local-only"|"cloud-copy"|"cloud-only"|"update-available"|"conflict"|"unavailable";
}
export type UnifiedScore = MusicItemWithAllData & { cloud?:LibraryCloudInfo };

export function mergeCloudCatalogue(local:MusicItemWithAllData[],view:CloudView|null):UnifiedScore[]{
  if(!view)return local;
  const identities=new Map(view.local.map(x=>[x.id,x.cloudId]));
  const remote=new Map(view.remote.map(x=>[x.id,x]));
  const seen=new Set<string>();
  const result:UnifiedScore[]=local.map(item=>{
    const cloudId=item.id===undefined?undefined:identities.get(item.id);
    if(!cloudId)return item;
    seen.add(cloudId);
    const r=remote.get(cloudId);
    const state:LibraryCloudInfo["state"]=!r?"local-only":r.status==="cloud-only"?"cloud-only":r.status==="on-device"?"cloud-copy":r.status;
    return {...item,cloud:{cloudId,remote:r,state}};
  });
  for(const r of view.remote){
    if(seen.has(r.id))continue;
    const p=r.payload,m=p?.metadata;
    result.push({
      title:r.title,uri:"",original_filename:p?.originalFilename??"",created_at:"",
      is_favourite:p?.favourite?1:0,setlists:r.setlists??[],
      metadata:m?{title:r.title,document_type:m.documentType??"",composer:m.composer??"",arranger:m.arranger??"",
        editor:m.editor??"",publisher:m.publisher??"",genre:m.genre??"",key_signature:m.keySignature??"",
        time_signature:m.timeSignature??"",page_count:m.pageCount??0,created_at:"",updated_at:"",labels:r.labels??[]}:null,
      cloud:{cloudId:r.id,remote:r,state:r.status==="on-device"||r.status==="update-available"?"cloud-only":r.status},
    });
  }
  return result;
}

export function filterCloudAvailability(items:UnifiedScore[],availability:CloudAvailability):UnifiedScore[]{
  if(availability==="all")return items;
  return items.filter(item=>availability==="on-device"?item.id!=null&&!!item.uri:!item.uri&&!!item.cloud);
}
