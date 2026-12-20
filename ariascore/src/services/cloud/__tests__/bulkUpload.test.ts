import {bulkOutcome,BulkSkip,DEFAULT_BULK_OPTIONS,makeBulkTasks,runBulkTasks,type BulkPlan} from "../bulkUpload";
const plan:BulkPlan={accountId:"a",rootId:"r",scores:[{id:1,cloudId:"s",title:"Score"}],setlists:[{id:1,cloudId:"l",name:"List"}],options:DEFAULT_BULK_OPTIONS,estimatedPdfBytes:123,pdfCandidates:1,unreadable:0};
describe("bulk upload ordering",()=>{
 it("uploads scores before supplements and setlists",()=>expect(makeBulkTasks(plan).map(t=>t.kind)).toEqual(["score","extra","extra","extra","setlist"]));
 it("skips dependent extras when score conflicts",async()=>{
   const calls:string[]=[];
   const p=await runBulkTasks(makeBulkTasks(plan),async t=>{calls.push(t.kind);if(t.kind==="score")throw new BulkSkip("Conflict");return true;},()=>false,()=>{});
   expect(calls).toEqual(["score","setlist"]);expect(p.skipped).toBe(4);expect(p.published).toBe(1);expect(p.done).toBe(5);
 });
 it("cancels at an item boundary and retains counts",async()=>{
   let cancel=false;const p=await runBulkTasks(makeBulkTasks(plan),async()=>{cancel=true;return true;},()=>cancel,()=>{});
   expect(p.cancelled).toBe(true);expect(p.done).toBe(1);expect(p.published).toBe(1);
 });
 it("stops on transport failure rather than continuing or marking it complete",async()=>{
   const p=await runBulkTasks(makeBulkTasks(plan),async()=>{throw Error("Network unavailable");},()=>false,()=>{});
   expect(p.stopped).toBe(true);expect(p.done).toBe(0);expect(p.issues).toHaveLength(1);
 });
});

describe("bulk outcome presentation",()=>{
  const complete={done:365,total:365,published:131,unchanged:234,skipped:0,current:"Finished",issues:[],cancelled:false,stopped:false};
  it("distinguishes successful completion from partial results",()=>{
    expect(bulkOutcome(complete)).toBe("success");
    expect(bulkOutcome({...complete,skipped:1})).toBe("attention");
    expect(bulkOutcome({...complete,cancelled:true})).toBe("cancelled");
    expect(bulkOutcome({...complete,stopped:true})).toBe("stopped");
    expect(bulkOutcome({...complete,done:364})).toBe("attention");
  });
});
