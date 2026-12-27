import { configuredSpanLength, minimumSpanLength, defaultSpanLength, isEditableSpan, resizeSpan, spanDefinitions, spanGeometry, MIN_SPAN_LENGTH, spanResizeHandles, spanEdgeAtPoint } from "../musicalSpans";
import type { SymbolAnnotation } from "../types";
import { validateAnnotationRecords } from "../annotationBackup";

const span = (glyph: string): SymbolAnnotation & { spanLength: number } => ({
  id: "span", type: "symbol", glyph, size: 0.04, position: { x: 0.5, y: 0.45 },
  spanLength: 0.3, pageIndex: 0, color: "#121212", opacity: 0.8, createdAt: 1, updatedAt: 1,
});

test("all new markings produce finite, valid geometry at page edges and various aspect ratios", () => {
  for (const glyph of Object.keys(spanDefinitions)) {
    for (const [width,height] of [[1000,1400],[1400,1000],[400,400]]) {
      for (const position of [{x:0,y:0},{x:1,y:1},{x:0.5,y:0.5}]) {
        const g = spanGeometry({...span(glyph),position},width,height);
        expect(g.strokes.length).toBeGreaterThan(0);
        expect(g.bounds.left).toBeGreaterThanOrEqual(0);
        expect(g.bounds.top).toBeGreaterThanOrEqual(0);
        expect(g.bounds.left + g.bounds.width).toBeLessThanOrEqual(width + 1e-9);
        expect(g.bounds.top + g.bounds.height).toBeLessThanOrEqual(height + 1e-9);
        for (const stroke of g.strokes) for (const p of stroke.points) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
          expect(p.x).toBeGreaterThanOrEqual(-1e-9); expect(p.x).toBeLessThanOrEqual(width + 1e-9);
          expect(p.y).toBeGreaterThanOrEqual(-1e-9); expect(p.y).toBeLessThanOrEqual(height + 1e-9);
        }
      }
    }
  }
});
test("horizontal staff resize preserves spacing, opposite handle, and page position", () => {
  const before = spanGeometry(span("spanStaff5"),1000,1400);
  const resized = resizeSpan(span("spanStaff5"),"end",0.2,1000,1400);
  const after = spanGeometry(resized,1000,1400);
  expect(after.start.x).toBeCloseTo(before.start.x);
  expect(after.start.y).toBeCloseTo(before.start.y);
  expect(after.end.x).toBeCloseTo(before.end.x+200);
  expect(after.strokes.map(stroke => stroke.points[0].y)).toEqual(before.strokes.map(stroke => stroke.points[0].y));
  expect(after.strokes).toHaveLength(5);
  expect(defaultSpanLength("spanStaff5",0.04)).toBeGreaterThan(defaultSpanLength("spanSlurAbove",0.04));
});
test("grand staff has ten lines, connecting line, two clefs and brace", () => {
  const g = spanGeometry(span("spanGrandStaff"),1000,1400);
  expect(g.strokes).toHaveLength(11);
  expect(g.marks.map(m=>m.glyph)).toEqual(["gClef","fClef","brace"]);
});
test("vertical arpeggio resize preserves opposite endpoint and width", () => {
  const s = span("spanArpeggio"); const a = spanGeometry(s,1000,1400);
  const next = resizeSpan(s,"start",-0.2,1000,1400), b = spanGeometry(next,1000,1400);
  expect(b.vertical).toBe(true);
  expect(b.end.y).toBeCloseTo(a.end.y);
  expect(b.start.y).toBeCloseTo(a.start.y-280);
  expect(b.bounds.width).toBeCloseTo(a.bounds.width);
  expect(resizeSpan(s,"start",10,1000,1400).spanLength).toBeCloseTo(MIN_SPAN_LENGTH);
});
test("new span data survives backup and invalid combinations are rejected", () => {
  const item = span("spanOttavaAlta"), records = [{musicId:1,updatedAt:1,annotations:[item]}];
  expect(isEditableSpan(item)).toBe(true);
  expect(validateAnnotationRecords(JSON.parse(JSON.stringify(records)))).toEqual(records);
  for (const invalid of [{...item,spanLength:0},{...item,spanLength:1.1},{...item,glyph:"accidentalFlat"}]) {
    expect(()=>validateAnnotationRecords([{...records[0],annotations:[invalid]}])).toThrow();
  }
});

test("new span dimensions are configured independently of stamp size", () => {
  const length = configuredSpanLength("spanStaff5", 0.42);
  const short = spanGeometry({...span("spanStaff5"), spanLength: length, size: 0.025}, 1000, 1400);
  const tall = spanGeometry({...span("spanStaff5"), spanLength: length, size: 0.07}, 1000, 1400);
  expect(short.bounds.width).toBeCloseTo(tall.bounds.width);
  expect(tall.bounds.height).toBeGreaterThan(short.bounds.height);
  expect(configuredSpanLength("spanStaff5", 2)).toBe(1);
  expect(configuredSpanLength("spanStaff5", 0)).toBe(MIN_SPAN_LENGTH);
});
test("staff cross-axis drag changes staff spacing but not horizontal length", () => {
  const object = span("spanStaff5");
  const before = spanGeometry(object, 1000, 1400);
  const updated = resizeSpan(object, "cross-end", 0.04, 1000, 1400);
  const after = spanGeometry(updated, 1000, 1400);
  expect(updated.spanLength).toBe(object.spanLength);
  expect(after.bounds.left).toBeCloseTo(before.bounds.left);
  expect(after.bounds.width).toBeCloseTo(before.bounds.width);
  expect(after.bounds.top).toBeCloseTo(before.bounds.top, 3);
  expect(after.bounds.height).toBeCloseTo(before.bounds.height + 56, 3);
  expect(after.strokes[1].points[0].y - after.strokes[0].points[0].y).toBeGreaterThan(before.strokes[1].points[0].y - before.strokes[0].points[0].y);
  const handles = spanResizeHandles(object, 1000, 1400);
  expect(handles.map(h => h.edge)).toEqual(["start", "end", "cross-start", "cross-end"]);
  for (const h of handles) expect(spanEdgeAtPoint(object, {x: h.point.x / 1000, y: h.point.y / 1400}, 1000, 1400)).toBe(h.edge);
  expect(spanResizeHandles(span("spanStaff1"), 1000, 1400)).toHaveLength(2);
});
test("vertical cross-axis resize leaves arpeggio height and opposite edge fixed", () => {
  const object = span("spanArpeggio");
  const before = spanGeometry(object, 1000, 1400);
  const updated = resizeSpan(object, "cross-start", -0.035, 1000, 1400);
  const after = spanGeometry(updated, 1000, 1400);
  expect(after.bounds.top).toBeCloseTo(before.bounds.top);
  expect(after.bounds.height).toBeCloseTo(before.bounds.height);
  expect(after.bounds.left + after.bounds.width).toBeCloseTo(before.bounds.left + before.bounds.width, 3);
  expect(after.bounds.width).toBeCloseTo(before.bounds.width + 35, 3);
});

test.each(["spanStaff1", "spanStaff4", "spanStaff5", "spanStaffTreble", "spanStaffBass", "spanStaffAlto", "spanGrandStaff"])("%s maintains staff spacing and fixed decoration geometry during width changes", glyph => {
  const object = {...span(glyph), size: 0.065};
  const width = 1000, height = 1400;
  const initial = spanGeometry(object, width, height);
  for (const edge of ["start", "end"] as const) {
    for (const delta of [-0.4, 0.4]) {
      const resized = resizeSpan(object, edge, delta, width, height);
      const g = spanGeometry(resized, width, height);
      expect(g.strokes.map(stroke => stroke.points[0].y)).toEqual(initial.strokes.map(stroke => stroke.points[0].y));
      expect(g.marks).toHaveLength(initial.marks.length);
      g.marks.forEach((m, i) => {
        expect(m.glyph).toBe(initial.marks[i].glyph);
        expect(m.size).toBeCloseTo(initial.marks[i].size);
        expect(m.x - g.start.x).toBeCloseTo(initial.marks[i].x - initial.start.x);
        expect(m.y).toBeCloseTo(initial.marks[i].y);
      });
      expect(g.strokes[0].points[0].x - g.start.x).toBeCloseTo(initial.strokes[0].points[0].x - initial.start.x);
      expect(g.bounds.width / width).toBeGreaterThanOrEqual(minimumSpanLength(glyph, object.size, width, height) - 1e-9);
      expect(edge === "start" ? g.end.x : g.start.x).toBeCloseTo(edge === "start" ? initial.end.x : initial.start.x);
    }
  }
});
test("grand staff clefs share their left edge and retain their correct staff-line anchors", () => {
  const g = spanGeometry({...span("spanGrandStaff"), size: 0.065, spanLength: MIN_SPAN_LENGTH}, 1000, 1400);
  const [treble, bass, brace] = g.marks;
  const staffHeight = g.strokes[4].points[0].y - g.strokes[0].points[0].y;
  expect(treble.x - staffHeight * 0.671 / 2).toBeCloseTo(bass.x - staffHeight * 0.689 / 2);
  expect(treble.y + staffHeight * 0.220).toBeCloseTo(g.strokes[3].points[0].y);
  expect(bass.y - staffHeight * 0.1865).toBeCloseTo(g.strokes[6].points[0].y);
  expect(brace.x).toBeLessThan(g.strokes[0].points[0].x);
  expect(configuredSpanLength("spanGrandStaff", MIN_SPAN_LENGTH, 0.065)).toBeCloseTo(g.bounds.width / 1000);
});

test.each(["spanStaffTreble", "spanStaffBass", "spanStaffAlto", "spanGrandStaff"])("%s scales decorations with staff spacing without changing staff length", glyph => {
  const small = spanGeometry({...span(glyph), size: 0.025}, 1000, 1400);
  const large = spanGeometry({...span(glyph), size: 0.065}, 1000, 1400);
  const spacingRatio = (large.strokes[1].points[0].y - large.strokes[0].points[0].y) /
    (small.strokes[1].points[0].y - small.strokes[0].points[0].y);
  expect(large.bounds.width).toBeCloseTo(small.bounds.width);
  expect(spacingRatio).toBeCloseTo(0.065 / 0.025);
  large.marks.forEach((m, i) => {
    expect(m.size / small.marks[i].size).toBeCloseTo(spacingRatio);
    expect((m.x - large.start.x) / (small.marks[i].x - small.start.x)).toBeCloseTo(spacingRatio);
  });
});
