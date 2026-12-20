import { decodeExtra,emptyExtra,sameExtra } from "../scoreExtras";
const pdfHash="a".repeat(64);
describe("portable score supplements",()=>{
  it("retains layer order and detects custom layers",()=>{
    const a=decodeExtra("annotation-document",{pdfHash,document:{annotations:[],layers:[{id:"default",name:"Default",visible:true,locked:false},{id:"other",name:"Marks",visible:true,locked:false}]}});
    expect(emptyExtra(a)).toBe(false);
    if(a.kind!=="annotation-document")throw Error("wrong kind");
    expect(sameExtra(a,{...a,document:{...a.document,layers:[...a.document.layers].reverse()}})).toBe(false);
  });
  it("validates label identity, name and colour",()=>{
    const label={id:"label-a",name:"Organ",colour:"#123456"};
    const a=decodeExtra("score-labels",{pdfHash,labels:[label]});
    expect(emptyExtra(a)).toBe(false);
    expect(()=>decodeExtra("score-labels",{pdfHash,labels:[label,label]})).toThrow();
    expect(()=>decodeExtra("score-labels",{pdfHash,labels:[{...label,name:""}]})).toThrow();
  });
  it("validates bookmark identities and ignores list ordering",()=>{
    const b={id:"a",page:1,label:null,createdAt:"2026-12-16"};
    const a=decodeExtra("score-bookmarks",{pdfHash,bookmarks:[b,{...b,id:"b"}]});
    expect(sameExtra(a,decodeExtra("score-bookmarks",{pdfHash,bookmarks:[{...b,id:"b"},b]}))).toBe(true);
    expect(()=>decodeExtra("score-bookmarks",{pdfHash,bookmarks:[b,b]})).toThrow();
    expect(()=>decodeExtra("score-bookmarks",{pdfHash,bookmarks:[{...b,page:0}]})).toThrow();
  });
});
