import type { AnnotationObject, SymbolAnnotation } from "./types";

export type HairpinEdge = "left" | "right";
export const MIN_HAIRPIN_LENGTH = 0.025;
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
