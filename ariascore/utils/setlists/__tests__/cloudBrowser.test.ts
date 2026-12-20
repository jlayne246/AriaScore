import {buildCloudBrowser,visibleCloudSetlists,sortUnifiedSetlists} from "../cloudBrowser";
import type {CloudView} from "../../../src/services/cloud/drive/liveLibrary";
const view:CloudView={binding:{accountId:"a",account:"a",rootId:"r",enabled:true},quota:{},local:[],remote:[],localSetlists:[],localFolders:[{id:5,cloudId:"parent"}],remoteSetlists:[{id:"set",name:"Recital",status:"cloud-only",revisionId:"r",entryCount:0,payload:{name:"Recital",description:null,notes:null,folders:[{id:"parent",name:"2026",parentId:null},{id:"child",name:"December",parentId:"parent"}],memberships:["child"],entries:[]}}]};
describe("cloud setlist browser",()=>{
 it("reuses local folder identity, creates a virtual child and preserves membership",()=>{
  const b=buildCloudBrowser([{id:5,name:"2026",parent_id:null,folder_count:0,setlist_count:0}],[],view,()=>-1);
  expect(b.folders).toHaveLength(2);expect(b.folders[1]).toMatchObject({id:-1,parent_id:5,cloudOnly:true,setlist_count:1});
  expect(visibleCloudSetlists(b.remoteOnly,{type:"root"},"")).toHaveLength(0);
  expect(visibleCloudSetlists(b.remoteOnly,{type:"folder",folderId:-1},"")).toHaveLength(1);
  expect(sortUnifiedSetlists([],b.remoteOnly,"name")[0].kind).toBe("cloud");
 });
 it("deduplicates setlists by stable identity",()=>{
  const b=buildCloudBrowser([], [{id:1,name:"Local",folder_ids:[],item_count:0,total_pages:0}],{...view,localSetlists:[{id:1,cloudId:"set",name:"Local"}]},()=>-1);
  expect(b.remoteOnly).toHaveLength(0);expect(b.matched.get(1)?.id).toBe("set");
 });
});
