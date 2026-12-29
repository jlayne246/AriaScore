import {decodeSetlist,sameSetlist} from "../setlistPayload";
const fixture={name:"Recital",description:null,notes:"Notes",folders:[{id:"child",name:"December",parentId:"parent"},{id:"parent",name:"2026",parentId:null}],memberships:["child"],
 entries:[{id:"entry-a",scoreId:"score",position:0,title:null,notes:"First",start:1,end:2},{id:"entry-b",scoreId:"score",position:1,title:"Repeat",notes:null,start:null,end:null}]};
describe("portable setlist",()=>{
 it("preserves repeated score entries, page ranges and nested folders",()=>{
   const p=decodeSetlist(fixture);expect(p.folders.map(f=>f.id)).toEqual(["parent","child"]);expect(p.entries).toEqual(fixture.entries);
   expect(sameSetlist(p,decodeSetlist({...fixture,folders:[...fixture.folders].reverse()}))).toBe(true);
 });
 it("rejects cycles, invalid ranges and duplicate entry identities",()=>{
   expect(()=>decodeSetlist({...fixture,folders:[{id:"a",name:"A",parentId:"a"}]})).toThrow();
   expect(()=>decodeSetlist({...fixture,entries:[{...fixture.entries[0],end:0}]})).toThrow();
   expect(()=>decodeSetlist({...fixture,entries:[fixture.entries[0],fixture.entries[0]]})).toThrow();
 });
});

test("setlist sections round-trip without changing legacy unsectioned payloads",()=>{
  const legacy=decodeSetlist(fixture);
  expect(legacy.entries[0]).not.toHaveProperty("sectionName");
  const withSection=decodeSetlist({...fixture,entries:fixture.entries.map((e,i)=>i===0?{...e,sectionName:"Before the Service"}:e)});
  expect(withSection.entries[0].sectionName).toBe("Before the Service");
  expect(sameSetlist(legacy,withSection)).toBe(false);
  expect(sameSetlist(withSection,decodeSetlist(withSection))).toBe(true);
});
