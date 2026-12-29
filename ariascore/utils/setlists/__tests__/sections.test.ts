import { assignSection, createSection, moveSection, renameSection, sameSectionSlots, sectionGroups } from "../sections";

const score = (id: number, section_name: string | null = null) => ({ id, section_name, music_id: 1, start_page: id });
const fixture = [score(1), score(2, "Service"), score(3, "Service"), score(4, "After"), score(5)];
const ids = (entries: ReturnType<typeof score>[]) => entries.map(e => e.id);

test("unsectioned setlists stay in order and sections remain contiguous", () => {
  expect(sectionGroups([score(1), score(2)]).map(g => [g.name, ids(g.entries)])).toEqual([[null, [1, 2]]]);
  expect(sectionGroups(fixture).map(g => [g.name, ids(g.entries)])).toEqual([[null,[1]],["Service",[2,3]],["After",[4]],[null,[5]]]);
});
test("create a section without changing order of an unsectioned programme", () => {
  const result = assignSection([score(1),score(2),score(3)],2,"Before");
  expect(ids(result)).toEqual([1,2,3]);
  expect(result[1].section_name).toBe("Before");
});
test("assign a repeated score entry to existing section without modifying excerpt or other entries", () => {
  const result = assignSection(fixture,5,"service");
  expect(ids(result)).toEqual([1,2,3,5,4]);
  expect(result[3]).toEqual({...fixture[4],section_name:"Service"});
  expect(fixture[4].section_name).toBeNull();
});
test("new section does not split existing named section", () => {
  const result = assignSection(fixture,2,"Prelude");
  expect(ids(result)).toEqual([1,3,2,4,5]);
  expect(sectionGroups(result).map(g=>g.name)).toEqual([null,"Service","Prelude","After",null]);
});
test("remove section keeps every score and the same order; reject duplicate rename", () => {
  expect(ids(renameSection(fixture,"Service",null))).toEqual(ids(fixture));
  expect(renameSection(fixture,"Service",null)[1].section_name).toBeNull();
  expect(()=>renameSection(fixture,"Service","after")).toThrow();
});
test("reorder an entire section without scrambling scores", () => {
  const key = sectionGroups(fixture)[1].key;
  expect(ids(moveSection(fixture,key,1))).toEqual([1,4,2,3,5]);
});
test("dragging within a section is allowed but crossing section boundaries is not", () => {
  expect(sameSectionSlots(fixture,[fixture[0],fixture[2],fixture[1],fixture[3],fixture[4]])).toBe(true);
  expect(sameSectionSlots(fixture,[fixture[1],fixture[0],fixture[2],fixture[3],fixture[4]])).toBe(false);
});


test("create section from multiple scores in performance order, not tap order", () => {
  const result = createSection([score(1),score(2),score(3),score(4)], [4,2], "  Anthems  ");
  expect(ids(result)).toEqual([1,2,4,3]);
  expect(sectionGroups(result).map(g=>[g.name,ids(g.entries)])).toEqual([[null,[1]],["Anthems",[2,4]],[null,[3]]]);
});
test("bulk creation retains existing section and excerpt identities", () => {
  const result = createSection(fixture, [5,2], "Prelude");
  expect(ids(result)).toEqual([1,3,2,5,4]);
  expect(result[2]).toEqual({...fixture[1],section_name:"Prelude"});
  expect(result[3]).toEqual({...fixture[4],section_name:"Prelude"});
});
test("bulk creation rejects empty, stale and duplicate-name selections", () => {
  expect(()=>createSection(fixture, [], "Music")).toThrow();
  expect(()=>createSection(fixture, [99], "Music")).toThrow();
  expect(()=>createSection(fixture, [1], "service")).toThrow();
  expect(()=>createSection(fixture, [1], " ")).toThrow();
});
