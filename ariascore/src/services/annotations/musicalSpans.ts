import type { AnnotationObject, AnnotationPoint, SymbolAnnotation } from "./types";

type SpanDefinition = {
  label: string;
  kind: "curve" | "gliss" | "wave" | "octave" | "volta" | "pedal" | "staff" | "arpeggio";
  below?: boolean;
  mark?: string;
  lines?: number;
  grand?: boolean;
  open?: boolean;
};

export const spanDefinitions: Record<string, SpanDefinition> = {
  spanSlurAbove: { label: "Slur above", kind: "curve" },
  spanSlurBelow: { label: "Slur below", kind: "curve", below: true },
  spanTieAbove: { label: "Tie above", kind: "curve" },
  spanTieBelow: { label: "Tie below", kind: "curve", below: true },
  spanGlissandoUp: { label: "Glissando up", kind: "gliss" },
  spanGlissandoDown: { label: "Glissando down", kind: "gliss", below: true },
  spanGlissandoWavyUp: { label: "Wavy glissando up", kind: "wave" },
  spanGlissandoWavyDown: { label: "Wavy glissando down", kind: "wave", below: true },
  spanTrill: { label: "Trill with extension", kind: "wave", mark: "ornamentTrill" },
  spanOttavaAlta: { label: "8va line", kind: "octave", mark: "ottavaAlta" },
  spanOttavaBassa: { label: "8vb line", kind: "octave", mark: "ottavaBassaVb", below: true },
  spanQuindicesimaAlta: { label: "15ma line", kind: "octave", mark: "quindicesimaAlta" },
  spanQuindicesimaBassa: { label: "15mb line", kind: "octave", mark: "quindicesimaBassaMb", below: true },
  spanVolta1: { label: "First ending (closed)", kind: "volta", mark: "timeSig1" },
  spanVolta2: { label: "Second ending (open)", kind: "volta", mark: "timeSig2", open: true },
  spanPedal: { label: "Sustain pedal line", kind: "pedal" },
  spanArpeggio: { label: "Arpeggio", kind: "arpeggio" },
  spanStaff1: { label: "Single line staff", kind: "staff", lines: 1 },
  spanStaff4: { label: "Four-line chant staff", kind: "staff", lines: 4 },
  spanStaff5: { label: "Five-line staff", kind: "staff", lines: 5 },
  spanStaffTreble: { label: "Treble staff", kind: "staff", lines: 5, mark: "gClef" },
  spanStaffBass: { label: "Bass staff", kind: "staff", lines: 5, mark: "fClef" },
  spanStaffAlto: { label: "Alto staff", kind: "staff", lines: 5, mark: "cClef" },
  spanGrandStaff: { label: "Grand staff (treble and bass)", kind: "staff", lines: 5, grand: true },
};

export type SpanEdge = "start" | "end" | "cross-start" | "cross-end";
export const MIN_SPAN_LENGTH = 0.025;
type PositionedSpan = Pick<SymbolAnnotation, "glyph" | "size" | "position"> & { spanLength: number };
type Point = Pick<AnnotationPoint, "x" | "y">;
type Mark = { glyph: string; x: number; y: number; size: number };
type Stroke = { points: Point[]; width: number };
export type SpanGeometry = {
  bounds: { left: number; top: number; width: number; height: number };
  start: Point; end: Point; vertical: boolean; strokes: Stroke[]; marks: Mark[];
};
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export function isSpanGlyph(id: string | undefined): boolean {
  return !!id && Object.prototype.hasOwnProperty.call(spanDefinitions, id);
}
export function isVerticalSpan(id: string): boolean { return spanDefinitions[id]?.kind === "arpeggio"; }
export function defaultSpanLength(id: string, size: number): number {
  if (spanDefinitions[id]?.kind === "staff") return clamp(size * 12, 0.24, 0.75);
  return clamp(size * (isVerticalSpan(id) ? 2.5 : 4), 0.08, 0.65);
}
// New stamps have a primary length independent of their size or spacing.
// Clefs have a fixed left margin and scale with staff spacing, never span length.
const staffClefMetrics: Record<string, {width: number; height: number; center: number}> = {
  gClef: {width: 0.671, height: 1.756, center: 0.220},
  fClef: {width: 0.689, height: 0.897, center: -0.1865},
  cClef: {width: 0.699, height: 1.012, center: 0},
};
const staffInset = (d: SpanDefinition, detail: number) => d.grand ? detail * 0.55 : 0;
export function minimumSpanLength(id: string, size: number, width = 1, height = 1): number {
  const d = spanDefinitions[id];
  if (d?.kind !== "staff" || (!d.grand && !d.mark)) return MIN_SPAN_LENGTH;
  const detail = Math.min(clamp(size * width, width * 0.005, width * 0.144), height * 0.22);
  const clefWidth = d.grand ? Math.max(staffClefMetrics.gClef.width, staffClefMetrics.fClef.width) : staffClefMetrics[d.mark!].width;
  // Space for the brace, clef, fixed padding and at least one staff space after the clef.
  return Math.max(MIN_SPAN_LENGTH, (staffInset(d, detail) + detail * 0.9 * (0.15 + clefWidth + 0.25)) / width);
}
export function configuredSpanLength(id: string, length?: number, size?: number): number {
  const minimum = size === undefined ? MIN_SPAN_LENGTH : minimumSpanLength(id, size);
  return clamp(typeof length === "number" && Number.isFinite(length) ? length : defaultSpanLength(id, 28 / 500), minimum, 1);
}
export function spanLengthLabel(id: string): string {
  return isVerticalSpan(id) ? "Vertical length" : "Horizontal length";
}
export function hasSpanCrossDimension(id: string): boolean {
  return isSpanGlyph(id) && spanDefinitions[id]?.lines !== 1;
}
export function isSpanCrossEdge(edge: SpanEdge): boolean {
  return edge === "cross-start" || edge === "cross-end";
}
export function isEditableSpan(object: AnnotationObject): object is SymbolAnnotation & { spanLength: number } {
  return object.type === "symbol" && isSpanGlyph(object.glyph) && typeof object.spanLength === "number" &&
    Number.isFinite(object.spanLength) && object.spanLength >= MIN_SPAN_LENGTH - 1e-9 && object.spanLength <= 1;
}
export function spanSizeLabel(id: string | undefined): string {
  const kind = id ? spanDefinitions[id]?.kind : undefined;
  return kind === "staff" ? "Staff height / spacing" : kind === "curve" ? "Curve height" :
    kind === "arpeggio" ? "Wave width" : kind === "volta" || kind === "pedal" ? "Bracket height" :
    kind === "gliss" ? "Line height" : "Height / detail";
}

// Length is relative to page width (horizontal) or page height (vertical).
// All points are in displayed page coordinates, so the PDF and live overlay share their geometry.
export function spanGeometry(object: PositionedSpan, width: number, height: number): SpanGeometry {
  const d = spanDefinitions[object.glyph];
  if (!d) throw new Error("Unknown musical span: " + object.glyph);
  const vertical = d.kind === "arpeggio";
  const primary = vertical ? height : width, secondary = vertical ? width : height;
  const length = clamp(object.spanLength, minimumSpanLength(object.glyph, object.size, width, height), 1) * primary;
  const rawSize = clamp(object.size * width, width * 0.005, width * 0.144);
  const ink = Math.min(width * 0.0018, height * 0.002);
  const detail = Math.min(rawSize, secondary * 0.22);
  const cross = Math.min(secondary, Math.max(ink * 4, d.grand ? detail * 3.2 : d.kind === "staff" ? detail * 1.8 : detail * 1.4));
  const startPrimary = clamp((vertical ? object.position.y : object.position.x) * primary - length / 2, 0, primary - length);
  const centerSecondary = clamp((vertical ? object.position.x : object.position.y) * secondary, cross / 2, secondary - cross / 2);
  const p = (t: number, offset = 0): Point => vertical ? { x: centerSecondary + offset, y: startPrimary + t * length } : { x: startPrimary + t * length, y: centerSecondary + offset };
  const strokes: Stroke[] = [], marks: Mark[] = [];
  const line = (points: Point[], strokeWidth = ink) => strokes.push({ points, width: strokeWidth });
  const mark = (glyph: string, t: number, offset: number, size: number) => marks.push({ glyph, ...p(t, offset), size });
  const h = detail * (d.below ? 1 : -1);
  if (d.kind === "curve") {
    const rise = h * (object.glyph.includes("Tie") ? 0.25 : 0.48);
    line(Array.from({length: 33}, (_, i) => { const t = i / 32; return p(t, 4 * t * (1 - t) * rise); }), ink * 1.3);
  } else if (d.kind === "gliss") {
    line([p(0, -h * 0.35), p(1, h * 0.35)]);
  } else if (d.kind === "wave" || d.kind === "arpeggio") {
    const labelSize = d.mark ? Math.min(detail * 0.7, length * 0.23) : 0;
    const begin = labelSize ? labelSize * 1.15 / length : 0;
    if (d.mark) mark(d.mark, labelSize / (2 * length), 0, labelSize);
    const amplitude = Math.min(detail * 0.13, width * 0.008);
    const cycles = Math.max(1, Math.min(160, Math.round((1 - begin) * length / Math.max(amplitude * 4, ink * 4))));
    const count = cycles * 8;
    line(Array.from({length: count + 1}, (_, i) => {
      const t = begin + (1 - begin) * i / count;
      const slope = d.mark || vertical ? 0 : (2 * t - 1) * h * 0.35;
      return p(t, slope + Math.sin(2 * Math.PI * cycles * i / count) * amplitude);
    }));
  } else if (d.kind === "octave") {
    const labelSize = Math.min(detail * 0.75, length * 0.27);
    mark(d.mark!, labelSize / (2 * length), 0, labelSize);
    const from = labelSize * 1.2 / length, dash = Math.max(ink * 3, detail * 0.18) / length;
    for (let t = from; t < 1; t += 2 * dash) line([p(t), p(Math.min(t + dash, 1))]);
    line([p(1), p(1, -h * 0.5)]);
  } else if (d.kind === "volta") {
    const top = -detail * 0.42, bottom = detail * 0.42;
    line([p(0, bottom), p(0, top), p(1, top), ...(d.open ? [] : [p(1, bottom)])]);
    const labelSize = Math.min(detail * 0.38, length * 0.17);
    mark(d.mark!, Math.min(0.22, labelSize * 0.9 / length), detail * 0.03, labelSize);
  } else if (d.kind === "pedal") {
    line([p(0, -detail * 0.42), p(0), p(1), p(1, -detail * 0.42)]);
  } else if (d.kind === "staff") {
    const staffHeight = detail * 0.9;
    const centers = d.grand ? [-staffHeight * 0.83, staffHeight * 0.83] : [0];
    const inset = staffInset(d, detail) / length;
    const lines = d.lines ?? 5;
    const staffInk = ink * 0.65;
    centers.forEach((center, j) => {
      for (let i = 0; i < lines; i++) {
        const y = center + (lines === 1 ? 0 : (i / (lines - 1) - 0.5) * staffHeight);
        line([p(inset, y), p(1, y)], staffInk);
      }
      const clef = d.grand ? (j === 0 ? "gClef" : "fClef") : d.mark;
      if (clef) {
        // Bravura outlines use 1000 font units per four staff spaces.
        // Align the actual clef origin with its designated line, not the glyph box center.
        const metrics = staffClefMetrics[clef];
        const clefSize = staffHeight * metrics.height;
        const anchor = center + (clef === "gClef" ? staffHeight / 4 : clef === "fClef" ? -staffHeight / 4 : 0);
        // Position by the true outline width, aligning the left edges of both grand-staff clefs.
        mark(clef, inset + staffHeight * (0.15 + metrics.width / 2) / length, anchor - metrics.center * staffHeight, clefSize);
      }
    });
    if (d.grand) {
      const outer = staffHeight * 1.33;
      line([p(inset, -outer), p(inset, outer)], staffInk);
      // Brace glyph is a genuine Bravura glyph, placed to the left of the staff.
      mark("brace", inset / 2, 0, Math.min(staffHeight * 2.66, cross));
    }
  }
  const minCross = Math.min(secondary, Math.max(cross, secondary * 0.02));
  const bounds = vertical
    ? { left: clamp(centerSecondary - minCross / 2, 0, width - minCross), top: startPrimary, width: minCross, height: length }
    : { left: startPrimary, top: clamp(centerSecondary - minCross / 2, 0, height - minCross), width: length, height: minCross };
  return { bounds, start: p(0), end: p(1), vertical, strokes, marks };
}

export function spanResizeHandles(object: PositionedSpan, width: number, height: number): {edge: SpanEdge; point: Point}[] {
  const g = spanGeometry(object, width, height);
  const handles: {edge: SpanEdge; point: Point}[] = [{edge: "start", point: g.start}, {edge: "end", point: g.end}];
  const b = g.bounds, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  if (hasSpanCrossDimension(object.glyph) && (g.vertical ? b.width : b.height) >= 24) {
    handles.push(
      {edge: "cross-start", point: g.vertical ? {x: b.left, y: cy} : {x: cx, y: b.top}},
      {edge: "cross-end", point: g.vertical ? {x: b.left + b.width, y: cy} : {x: cx, y: b.top + b.height}}
    );
  }
  return handles;
}
export function spanEdgeAtPoint(object: PositionedSpan, point: Point, width: number, height: number): SpanEdge | undefined {
  const b = spanGeometry(object, width, height).bounds;
  const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  let nearest: SpanEdge | undefined, minDistance = Infinity;
  for (const handle of spanResizeHandles(object, width, height)) {
    const distance = Math.hypot(point.x * width - handle.point.x, point.y * height - handle.point.y);
    const radius = Math.min(18, Math.max(4, Math.hypot(handle.point.x - cx, handle.point.y - cy) * 0.65));
    if (distance <= radius && distance < minDistance) { nearest = handle.edge; minDistance = distance; }
  }
  return nearest;
}

function resizeSpanCross(object: SymbolAnnotation & {spanLength: number}, edge: SpanEdge, delta: number, width: number, height: number) {
  if (!hasSpanCrossDimension(object.glyph) || delta === 0) return object;
  const g = spanGeometry(object, width, height);
  const dimension = g.vertical ? width : height;
  const axis = g.vertical ? "x" : "y";
  const start = g.vertical ? g.bounds.left : g.bounds.top;
  const length = g.vertical ? g.bounds.width : g.bounds.height;
  const end = start + length;
  const d = spanDefinitions[object.glyph];
  const ink = Math.min(width * 0.0018, height * 0.002);
  const factor = d.grand ? 3.2 : d.kind === "staff" ? 1.8 : 1.4;
  const crossLength = (size: number) => {
    const detail = Math.min(clamp(size * width, width * 0.005, width * 0.144), dimension * 0.22);
    return Math.min(dimension, Math.max(ink * 4, detail * factor, dimension * 0.02));
  };
  const minSize = 1 / 500, maxSize = 72 / 500;
  const minLength = crossLength(minSize), maxLength = crossLength(maxSize);
  const fromStart = edge === "cross-start";
  const available = fromStart ? end : dimension - start;
  const target = clamp(length + delta * dimension * (fromStart ? -1 : 1), minLength, Math.min(maxLength, available));
  let low = minSize, high = maxSize;
  for (let i = 0; i < 22; i++) {
    const mid = (low + high) / 2;
    if (crossLength(mid) < target) low = mid; else high = mid;
  }
  const size = (low + high) / 2, extent = crossLength(size);
  const center = (fromStart ? end - extent / 2 : start + extent / 2) / dimension;
  return {...object, size, position: {...object.position, [axis]: clamp(center, 0, 1)}};
}

export function resizeSpan(object: SymbolAnnotation & {spanLength: number}, edge: SpanEdge, delta: number, width: number, height: number) {
  if (isSpanCrossEdge(edge)) return resizeSpanCross(object, edge, delta, width, height);
  const g = spanGeometry(object, width, height);
  const axis = g.vertical ? "y" : "x", dimension = g.vertical ? height : width;
  const a = g.start[axis] / dimension, b = g.end[axis] / dimension;
  const minimum = minimumSpanLength(object.glyph, object.size, width, height);
  const start = edge === "start" ? clamp(a + delta, 0, b - minimum) : a;
  const end = edge === "end" ? clamp(b + delta, a + minimum, 1) : b;
  return {...object, spanLength: end - start, position: {...object.position, [axis]: (start + end) / 2}};
}

// Stable thumbnail, also used when a span is selected as a link marker.
export function spanPreviewGeometry(id: string): SpanGeometry {
  const kind = spanDefinitions[id]?.kind;
  const geometry = spanGeometry({glyph: id, position: {x: 0.5, y: 0.5}, size: kind === "staff" ? 0.17 : 0.25, spanLength: 0.85}, 100, 100);
  // Thicker thumbnail strokes remain legible at the small palette tile size.
  return {...geometry, strokes: geometry.strokes.map(stroke => ({...stroke, width: Math.max(stroke.width, kind === "staff" ? 1.15 : 1.65)}))};
}
