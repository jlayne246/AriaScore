import { jpegOrientation, neutralizeJpegOrientation, pageRotation } from "../scanImage";

function exif(orientation:number) {
  return Uint8Array.from([255,216,255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,orientation,0,0,0,0,0,0,0,255,217]);
}
describe("scan image orientation",()=>{
  test.each([[1,0],[3,180],[6,90],[8,270]])("EXIF %i maps to %i degrees",(tag,rotation)=>{
    expect(jpegOrientation(exif(tag))).toBe(tag);
    expect(pageRotation(tag,0)).toBe(rotation);
  });
  test("manual rotation combines with EXIF and wraps",()=>expect(pageRotation(8,90)).toBe(0));
  test("missing or truncated EXIF falls back to normal",()=>expect(jpegOrientation(Uint8Array.from([255,216,255,225,0,99]))).toBe(1));
  test("mirrored EXIF is rejected",()=>expect(()=>pageRotation(2,0)).toThrow());
});

test("filtered decoder can neutralize EXIF while preserving saved rotation",()=>{const source=exif(6);const bytes=source.slice();expect(neutralizeJpegOrientation(bytes)).toBe(6);expect(jpegOrientation(bytes)).toBe(1);expect(jpegOrientation(source)).toBe(6);});
