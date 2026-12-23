import { parseSignatures,serializeSignatures,splitSignature,nextSignature } from "../signatures";
test("keeps a single legacy signature and custom value",()=>{
  expect(serializeSignatures(parseSignatures("C major"))).toBe("C major");
  expect(serializeSignatures(parseSignatures("Free metre"))).toBe("Free metre");
  expect(parseSignatures("")).toEqual([]);
});
test("preserves order and removes duplicates",()=>{
  expect(serializeSignatures(["G major","E minor","G major"])).toBe("G major; E minor");
  expect(parseSignatures("4/4; 6/8; 4/4")).toEqual(["4/4","6/8"]);
  expect(nextSignature(["4/4"],"time")).toBe("3/4");
  expect(nextSignature(["C major"],"key")).toBe("C minor");
  expect(splitSignature("F♯ minor","key")).toEqual(["F#","minor"]);
  expect(splitSignature("7/8","time")).toEqual(["7","8"]);
});
