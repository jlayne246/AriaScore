import type { AnnotationObject, SymbolAnnotation } from "./types";

export type HairpinEdge = "left" | "right";
export const MIN_HAIRPIN_LENGTH = 0.025;
export const DEFAULT_NEW_HAIRPIN_LENGTH = 0.17;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function isHairpinGlyph(glyph: string | undefined): boolean {
  return glyph === "dynamicCrescendoHairpin" || glyph === "dynamicDiminuendoHairpin";
}

export function defaultHairpinLength(size: number): number {
  return clamp(size * 3, 0.08, 0.6);
}

// Absent length deliberately means a legacy, fixed-size Bravura stamp.
export function isStretchableHairpin(object: AnnotationObject): object is SymbolAnnotation & { hairpinLength: number } {
  return object.type === "symbol" && isHairpinGlyph(object.glyph) &&
    typeof object.hairpinLength === "number" && Number.isFinite(object.hairpinLength) && object.hairpinLength > 0;
}

export function hairpinGeometry(object: SymbolAnnotation & { hairpinLength: number }, width: number, height: number) {
  const length = clamp(object.hairpinLength, MIN_HAIRPIN_LENGTH, 1) * width;
  const strokeWidth = Math.min(width * 0.0022, height * 0.04);
  const opening = Math.min(Math.max(object.size * width * 0.45, strokeWidth * 2), height - strokeWidth);
  const left = clamp(object.position.x * width - length / 2, 0, width - length);
  const centerY = clamp(object.position.y * height, (opening + strokeWidth) / 2, height - (opening + strokeWidth) / 2);
  const right = left + length;
  const top = centerY - opening / 2, bottom = centerY + opening / 2;
  const crescendo = object.glyph === "dynamicCrescendoHairpin";
  const tip = { x: crescendo ? left : right, y: centerY };
  const openX = crescendo ? right : left;
  return { left, right, centerY, opening, strokeWidth, tip, upper: { x: openX, y: top }, lower: { x: openX, y: bottom } };
}

// Move just the selected endpoint; preserve the opposite endpoint, y and size.
export function resizeHairpin(object: SymbolAnnotation & { hairpinLength: number }, edge: HairpinEdge, dx: number, width: number, height: number) {
  const geometry = hairpinGeometry(object, width, height);
  const left = edge === "left" ? clamp(geometry.left / width + dx, 0, geometry.right / width - MIN_HAIRPIN_LENGTH) : geometry.left / width;
  const right = edge === "right" ? clamp(geometry.right / width + dx, geometry.left / width + MIN_HAIRPIN_LENGTH, 1) : geometry.right / width;
  return { ...object, hairpinLength: right - left, position: { ...object.position, x: (left + right) / 2 } };
}

// A new symbol's length is independent of the size/opening slider.
export function configuredHairpinLength(length?: number): number {
  return typeof length === "number" && Number.isFinite(length)
    ? clamp(length, MIN_HAIRPIN_LENGTH, 1) : DEFAULT_NEW_HAIRPIN_LENGTH;
}

// Older stamps used a square glyph box. Convert only when the user edits length,
// not on load, so their existing documents remain visually unchanged.
export function hairpinForResize(object: AnnotationObject, center?: {x: number; y: number}): (SymbolAnnotation & {hairpinLength: number}) | undefined {
  if (isStretchableHairpin(object)) return object;
  if (object.type !== "symbol" || !isHairpinGlyph(object.glyph)) return undefined;
  return {...object, position: center ?? object.position, hairpinLength: configuredHairpinLength(object.size)};
}

// Accept the whole open edge as well as its handle; use a proportional x radius
// so a short hairpin still leaves a middle region for moving the object.
export function hairpinEdgeAtPoint(object: SymbolAnnotation & {hairpinLength: number}, point: {x:number; y:number}, width: number, height: number): HairpinEdge | undefined {
  const g = hairpinGeometry(object,width,height);
  const radiusX = Math.min(24, Math.max(5,(g.right-g.left)*0.34));
  const radiusY = Math.max(18,g.opening/2+10);
  const dxLeft = Math.abs(point.x*width-g.left), dxRight = Math.abs(point.x*width-g.right);
  if (Math.abs(point.y*height-g.centerY)>radiusY || Math.min(dxLeft,dxRight)>radiusX) return undefined;
  return dxLeft <= dxRight ? "left" : "right";
}
