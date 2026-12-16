import {exactIdentityMatches,uniqueIdentityMatches} from "../identityReconciliation";
import type {ScorePayload} from "../scorePayload";
const p:ScorePayload={title:"Score",originalFilename:"score.pdf",favourite:false,metadata:null,blob:{sha256:"a".repeat(64),bytes:123,objectId:"remote"}};
const l={id:1,cloudId:"local",payload:{...p,blob:{...p.blob,objectId:"local"}}};
const r={id:"remote",payload:p};
describe("existing score reconciliation",()=>{
 it("matches a unique identical PDF and metadata without using provider object IDs",()=>expect(exactIdentityMatches([l],[r])).toHaveLength(1));
 it("does not match the same title with a different PDF",()=>expect(exactIdentityMatches([l],[{...r,payload:{...p,blob:{...p.blob,sha256:"b".repeat(64)}}}])).toHaveLength(0));
 it("preserves divergent metadata",()=>expect(exactIdentityMatches([l],[{...r,payload:{...p,title:"Edited"}}])).toHaveLength(0));
 it("rejects ambiguous local or remote matches",()=>{expect(exactIdentityMatches([l,{...l,id:2,cloudId:"other"}],[r])).toHaveLength(0);expect(exactIdentityMatches([l],[r,{...r,id:"other"}])).toHaveLength(0);});
});

it("links a unique same-title PDF with divergent details but requires review",()=>{
 const different={...r,payload:{...p,favourite:true}};
 expect(uniqueIdentityMatches([l],[different])[0].identical).toBe(false);
 expect(exactIdentityMatches([l],[different])).toHaveLength(0);
 expect(uniqueIdentityMatches([l],[{...r,payload:{...p,title:"Another edition"}}])).toHaveLength(0);
});
