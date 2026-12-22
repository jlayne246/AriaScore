import {rotateMissingDownloads,shouldContinueDownloads} from "../downloadQueue";
const ids=(...ids:string[])=>ids.map(entity_id=>({entity_id}));
describe("automatic download backlog",()=>{
  it("rotates past previously failed items and removed completed items",()=>{
    expect(rotateMissingDownloads(ids("a","b","c","d"),"b")).toEqual(ids("c","d","a","b"));
    expect(rotateMissingDownloads(ids("a","c","d"),"b")).toEqual(ids("c","d","a"));
    expect(rotateMissingDownloads(ids("a","b"),"b")).toEqual(ids("a","b"));
  });
  it("continues a productive bounded download pass, but never spins on failure",()=>{
    expect(shouldContinueDownloads(12,10,12,45)).toBe(true);
    expect(shouldContinueDownloads(12,0,12,45)).toBe(false);
    expect(shouldContinueDownloads(12,12,12,12)).toBe(false);
    expect(shouldContinueDownloads(3,3,12,45)).toBe(false);
  });
});
