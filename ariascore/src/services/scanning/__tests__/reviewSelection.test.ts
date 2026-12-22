import { selectedReviewIndex, selectionAfterRemoval } from "../reviewSelection";
const pages = [{id:"a"},{id:"b"},{id:"c"}];
test("selects the first page by default and keeps selection across reordering",()=>{
  expect(selectedReviewIndex(pages,null)).toBe(0);
  expect(selectedReviewIndex([pages[2],pages[0],pages[1]],"b")).toBe(2);
  expect(selectedReviewIndex([],"a")).toBe(-1);
});
test("removal advances or goes back without losing the current page",()=>{
  expect(selectionAfterRemoval(pages,"b","b")).toBe("c");
  expect(selectionAfterRemoval(pages,"c","c")).toBe("b");
  expect(selectionAfterRemoval(pages,"b","a")).toBe("b");
  expect(selectionAfterRemoval([pages[0]],"a","a")).toBeNull();
});
