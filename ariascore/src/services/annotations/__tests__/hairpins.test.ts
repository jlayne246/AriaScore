import { configuredHairpinLength, hairpinEdgeAtPoint, hairpinForResize, defaultHairpinLength, hairpinGeometry, isStretchableHairpin, resizeHairpin } from "../hairpins";
import { validateAnnotationRecords } from "../annotationBackup";
import type { SymbolAnnotation } from "../types";

const hairpin: SymbolAnnotation & {hairpinLength: number} = {
  id: "h", type: "symbol", glyph: "dynamicCrescendoHairpin", pageIndex: 0,
  position: {x: 0.5, y: 0.4}, size: 0.04, hairpinLength: 0.2,
  color: "#000000", opacity: 0.65, createdAt: 1, updatedAt: 1,
};

test("new hairpin length has reasonable bounds and legacy stamps stay unchanged", () => {
  expect(defaultHairpinLength(0.04)).toBeCloseTo(0.12);
  expect(isStretchableHairpin(hairpin)).toBe(true);
  expect(isStretchableHairpin({...hairpin,hairpinLength:undefined})).toBe(false);
});

test("resize either edge independently without scaling width of ink or changing opening", () => {
  const before = hairpinGeometry(hairpin, 1000, 1400);
  const right = resizeHairpin(hairpin, "right", 0.2, 1000, 1400);
  const after = hairpinGeometry(right, 1000, 1400);
  expect(after.left).toBeCloseTo(before.left);
  expect(after.right).toBeCloseTo(before.right+200);
  expect(after.opening).toBe(before.opening);
  expect(after.strokeWidth).toBe(before.strokeWidth);
  expect(after.centerY).toBe(before.centerY);
  const left = resizeHairpin(right, "left", -0.15, 1000, 1400);
  expect(hairpinGeometry(left, 1000, 1400).right).toBeCloseTo(after.right);
  expect(left.hairpinLength).toBeCloseTo(0.55);
});

test("direction and minimum length are correct even after crossing a handle", () => {
  const a = hairpinGeometry(hairpin, 1000, 1400);
  const b = hairpinGeometry({...hairpin,glyph:"dynamicDiminuendoHairpin"},1000,1400);
  expect(a.tip.x).toBe(a.left);
  expect(b.tip.x).toBe(b.right);
  expect(resizeHairpin(hairpin,"left",10,1000,1400).hairpinLength).toBeCloseTo(0.025);
  expect(hairpinGeometry(resizeHairpin(hairpin,"right",10,1000,1400),1000,1400).right).toBeCloseTo(1000);
});

test("backup round trip retains geometry and rejects malformed length",()=>{
  const records = [{musicId:1,updatedAt:1,annotations:[hairpin]}];
  expect(validateAnnotationRecords(JSON.parse(JSON.stringify(records)))).toEqual(records);
  expect(()=>validateAnnotationRecords([{...records[0],annotations:[{...hairpin,hairpinLength:-1}]}])).toThrow();
  expect(()=>validateAnnotationRecords([{...records[0],annotations:[{...hairpin,glyph:"noteWhole"}]}])).toThrow();
  expect(()=>validateAnnotationRecords([{...records[0],annotations:[{...hairpin,hairpinLength:undefined}]}])).not.toThrow();
});

test("independent length setting preserves opening even when size is changed", () => {
  const a = hairpinGeometry({...hairpin,hairpinLength:configuredHairpinLength(0.2)},1000,1400);
  const b = hairpinGeometry({...hairpin,hairpinLength:configuredHairpinLength(0.6)},1000,1400);
  expect(b.right-b.left).toBeCloseTo(600);
  expect(a.opening).toBe(b.opening);
  const c = hairpinGeometry({...hairpin,size:0.08,hairpinLength:configuredHairpinLength(0.6)},1000,1400);
  expect(c.right-c.left).toBeCloseTo(600);
  expect(c.opening).toBeGreaterThan(b.opening);
  expect(configuredHairpinLength(2)).toBe(1);
  expect(configuredHairpinLength(-1)).toBe(0.025);
});

test("both open corners are resize targets and center remains available for moving", () => {
  for (const glyph of ["dynamicCrescendoHairpin","dynamicDiminuendoHairpin"]) {
    const object = {...hairpin,glyph,size:0.14};
    const g = hairpinGeometry(object,1000,1400);
    const edge = glyph === "dynamicCrescendoHairpin" ? "right" : "left";
    for (const corner of [g.upper,g.lower]) {
      expect(hairpinEdgeAtPoint(object,{x:corner.x/1000,y:corner.y/1400},1000,1400)).toBe(edge);
    }
    expect(hairpinEdgeAtPoint(object,object.position,1000,1400)).toBeUndefined();
  }
});

test("old stamps become adjustable only through explicit editing", () => {
  const legacy = {...hairpin,hairpinLength:undefined};
  expect(isStretchableHairpin(legacy)).toBe(false);
  const converted = hairpinForResize(legacy)!;
  expect(converted.hairpinLength).toBeCloseTo(legacy.size);
  expect(legacy.hairpinLength).toBeUndefined();
  expect(resizeHairpin(converted,"right",0.2,1000,1400).hairpinLength).toBeCloseTo(legacy.size+0.2);
  expect(hairpinForResize({...legacy,glyph:"noteWhole"})).toBeUndefined();
});
