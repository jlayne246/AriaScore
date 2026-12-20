import { CLOUD_SCORE_TITLE_SQL } from "../scoreTitle";
import { decodeScorePayload, sameScoreContent } from "../scorePayload";

type Db = { exec(sql:string):void; prepare(sql:string):{all():unknown[]}; close():void };
const native = process.getBuiltinModule?.("node:sqlite") as {DatabaseSync:new(path:string)=>Db}|undefined;

describe("cloud score title",()=>{
  it("uses previously edited metadata titles and falls back for untagged or blank metadata",()=>{
    if(!native)throw Error("Node SQLite required");
    const db=new native.DatabaseSync(":memory:");
    try{
      db.exec(`CREATE TABLE music(id INTEGER PRIMARY KEY,title TEXT);
        CREATE TABLE music_metadata(id INTEGER PRIMARY KEY,title TEXT);
        INSERT INTO music VALUES(1,'Original'),(2,'Untagged'),(3,'Fallback');
        INSERT INTO music_metadata VALUES(1,'Renamed'),(3,'   ');`);
      const rows=db.prepare(`SELECT m.id,${CLOUD_SCORE_TITLE_SQL} AS title FROM music m LEFT JOIN music_metadata mm ON mm.id=m.id ORDER BY m.id`).all();
      expect(rows).toEqual([{id:1,title:"Renamed"},{id:2,title:"Untagged"},{id:3,title:"Fallback"}]);
    }finally{db.close();}
  });
  it("detects a title-only edit without changing the PDF reference",()=>{
    const original=decodeScorePayload({title:"Original",originalFilename:"score.pdf",favourite:false,metadata:null,blob:{objectId:"id",sha256:"a".repeat(64),bytes:123}});
    const renamed={...original,title:"Renamed"};
    expect(sameScoreContent(original,renamed)).toBe(false);
    expect(renamed.blob).toEqual(original.blob);
  });
});
