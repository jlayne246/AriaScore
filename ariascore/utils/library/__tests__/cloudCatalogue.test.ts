import {mergeCloudCatalogue,filterCloudAvailability} from "../cloudCatalogue";
import type {CloudView} from "../../../src/services/cloud/drive/liveLibrary";
import type {MusicItemWithAllData} from "../../../types";
const local:MusicItemWithAllData={id:1,title:"Local title",uri:"file:///score.pdf",original_filename:"score.pdf",created_at:"",is_favourite:0,setlists:[],metadata:null};
const view:CloudView={binding:{accountId:"a",account:"a",rootId:"r",enabled:true},quota:{},local:[{id:1,cloudId:"same",title:"Local title"}],localSetlists:[],remoteSetlists:[],remote:[{id:"same",title:"Cloud title",revisionId:"r1",status:"on-device"},{id:"other",title:"Other",revisionId:"r2",status:"cloud-only",payload:{title:"Other",originalFilename:"other.pdf",favourite:true,metadata:null,blob:{objectId:"object",sha256:"a".repeat(64),bytes:1}}}]};
describe("unified cloud catalogue",()=>{
 it("deduplicates by stable ID and never assigns a local ID or URI to cloud-only rows",()=>{
  const all=mergeCloudCatalogue([local],view);expect(all).toHaveLength(2);expect(all[0].title).toBe("Local title");expect(all[0].cloud?.state).toBe("cloud-copy");expect(all[1].id).toBeUndefined();expect(all[1].uri).toBe("");expect(all[1].is_favourite).toBe(1);
  expect(filterCloudAvailability(all,"on-device")).toEqual([all[0]]);expect(filterCloudAvailability(all,"cloud-only")).toEqual([all[1]]);
 });
 it("shows ordinary local catalogue when disconnected",()=>expect(mergeCloudCatalogue([local],null)).toEqual([local]));
});
