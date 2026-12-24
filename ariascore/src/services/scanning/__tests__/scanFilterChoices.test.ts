import {visibleScanFilters,defaultScanFilterStrength,usesShadowCorrection} from "../../images/colorFilters";

test("shows four distinct scan presets without changing black and white defaults",()=>{
  expect(visibleScanFilters().map(f=>f.value)).toEqual(["original","shadows","music","blackWhite"]);
  expect(defaultScanFilterStrength("blackWhite")).toBe(.5);
  for(const f of ["shadows","music","blackWhite"] as const)expect(usesShadowCorrection(f)).toBe(true);
});
test("retains the existing selection for legacy presets",()=>{
  expect(visibleScanFilters("enhanced").map(f=>f.value)).toEqual(["original","shadows","music","blackWhite","enhanced"]);
  expect(visibleScanFilters("grayscale").map(f=>f.value)).toEqual(["original","shadows","music","blackWhite","grayscale"]);
});
