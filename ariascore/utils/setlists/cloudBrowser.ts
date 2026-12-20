import type {CloudView,CloudSetlist} from "../../src/services/cloud/drive/liveLibrary";
import type {SetlistFolderSummary,SetlistWithFolders,SetlistLocation,SetlistSortMode} from "./types";
import {sortSetlists} from "./sorting";
export type CloudFolder=SetlistFolderSummary & {cloudOnly?:boolean;cloudId?:string};
export type CloudSetlistRow={remote:CloudSetlist;folderIds:number[]};
export function buildCloudBrowser(localFolders:SetlistFolderSummary[],localSetlists:SetlistWithFolders[],view:CloudView|null,allocate:(id:string)=>number){
  const folders:CloudFolder[]=localFolders.map(f=>({...f}));
  const localIds=new Set(localSetlists.map(s=>s.id));
  const localIdentities=new Map((view?.localSetlists??[]).filter(s=>localIds.has(s.id)).map(s=>[s.cloudId,s.id]));
  const localFolderIds=new Set(localFolders.map(f=>f.id));
  const folderIds=new Map((view?.localFolders??[]).filter(f=>localFolderIds.has(f.id)).map(f=>[f.cloudId,f.id]));
  const byId=new Map(folders.map(f=>[f.id,f]));
  const remoteOnly:CloudSetlistRow[]=[];
  const matched=new Map<number,CloudSetlist>();
  for(const remote of view?.remoteSetlists??[]){
    const local=localIdentities.get(remote.id);
    if(local!==undefined){matched.set(local,remote);continue;}
    const members:number[]=[];
    for(const f of remote.payload?.folders??[]){
      if(folderIds.has(f.id))continue;
      const id=allocate(f.id);
      const parentId=f.parentId===null?null:folderIds.get(f.parentId);
      if(parentId===undefined)continue;
      const row:CloudFolder={id,cloudOnly:true,cloudId:f.id,name:f.name,parent_id:parentId,folder_count:0,setlist_count:0};
      folders.push(row);byId.set(id,row);folderIds.set(f.id,id);
      if(parentId!==null){const parent=byId.get(parentId);if(parent)parent.folder_count++;}
    }
    for(const member of remote.payload?.memberships??[]){
      const id=folderIds.get(member);
      if(id===undefined)continue;
      members.push(id);const folder=byId.get(id);if(folder)folder.setlist_count++;
    }
    remoteOnly.push({remote,folderIds:members});
  }
  return {folders,remoteOnly,matched};
}
export function visibleCloudSetlists(rows:CloudSetlistRow[],location:SetlistLocation,query:string){
  return rows.filter(row=>query? [row.remote.name,row.remote.payload?.description??""].some(v=>v.toLowerCase().includes(query)):
    location.type==="all"|| (location.type==="root"?row.folderIds.length===0:row.folderIds.includes(location.folderId)));
}
export function sortUnifiedSetlists(local:SetlistWithFolders[],remote:CloudSetlistRow[],mode:SetlistSortMode){
  const wrappers=[
    ...local.map(item=>({...item,kind:"local" as const,item})),
    ...remote.map((item,i)=>({id:-i-1,name:item.remote.name,item_count:item.remote.entryCount,total_pages:0,kind:"cloud" as const,item})),
  ];
  return sortSetlists(wrappers,mode);
}
