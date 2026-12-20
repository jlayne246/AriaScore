import { decodeScorePayload, sameScoreContent, scoreWireValue } from "../scorePayload";
const fixture = {title:"Prelude",originalFilename:"prelude.pdf",favourite:false,metadata:null,
  blob:{objectId:"drive-id",sha256:"a".repeat(64),bytes:123}};
describe("portable score metadata",()=>{
  it("round trips without local URIs or integer IDs",()=>{
    const payload=decodeScorePayload(fixture);
    expect(decodeScorePayload(scoreWireValue(payload))).toEqual(payload);
    expect(JSON.stringify(scoreWireValue(payload))).not.toContain('"uri":');
  });
  it("compares equivalent content across physical Drive IDs",()=>{
    const a=decodeScorePayload(fixture);
    const b=decodeScorePayload({...fixture,blob:{...fixture.blob,objectId:"another"}});
    expect(sameScoreContent(a,b)).toBe(true);
    expect(sameScoreContent(a,{...b,title:"Different"})).toBe(false);
  });
  it("rejects invalid score data",()=>{
    expect(()=>decodeScorePayload({...fixture,title:""})).toThrow();
    expect(()=>decodeScorePayload({...fixture,favourite:"false"})).toThrow();
    expect(()=>decodeScorePayload({...fixture,blob:{...fixture.blob,bytes:-1}})).toThrow();
  });
});
