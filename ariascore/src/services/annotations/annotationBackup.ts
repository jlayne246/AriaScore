import { annotationLayerId, defaultAnnotationLayers, type Annotation, type AnnotationLayer } from "./types";
import { isSpanGlyph, MIN_SPAN_LENGTH } from "./musicalSpans";
import { isHairpinGlyph, MIN_HAIRPIN_LENGTH } from "./hairpins";

import {
  MAX_LINK_LABEL_LENGTH,
} from "./linkMarkers";

export interface AnnotationRecord {
  musicId: number;
  updatedAt: number;
  annotations: Annotation[];
  layers?: AnnotationLayer[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonnegativeInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isSafeInteger(value) && value >= 0;
}

function isPoint(value: unknown): boolean {
  return isObject(value) &&
    isFiniteNumber(value.x) && value.x >= 0 && value.x <= 1 &&
    isFiniteNumber(value.y) && value.y >= 0 && value.y <= 1 &&
    (value.pressure === undefined || isFiniteNumber(value.pressure));
}

function isLinkMarker(
  value: unknown
): boolean {
  if (!isObject(value)) {
    return false;
  }

  if (
    value.style !== "filled" &&
    value.style !== "outlined" &&
    value.style !== "plain"
  ) {
    return false;
  }

  switch (value.type) {
    case "arrow":
      return true;

    case "page":
      return (
        typeof value.showPrefix ===
          "boolean" &&
        (
          value.labelOverride ===
            undefined ||
          (
            typeof value.labelOverride ===
              "string" &&
            value.labelOverride.length <=
              MAX_LINK_LABEL_LENGTH
          )
        )
      );

    case "text":
      return (
        typeof value.text === "string" &&
        value.text.trim().length > 0 &&
        value.text.length <=
          MAX_LINK_LABEL_LENGTH
      );

    case "symbol":
      return (
        typeof value.glyph === "string" &&
        /^[a-z0-9]+$/i.test(value.glyph) &&
        value.glyph.length <= 100
      );

    default:
      return false;
  }
}

function isAnnotation(value: unknown, allowObjects: boolean): value is Annotation {
  if (!(isObject(value) &&
    typeof value.id === "string" && value.id.length > 0 &&
    (value.layerId === undefined || (typeof value.layerId === "string" && value.layerId.length > 0)) &&
    isNonnegativeInteger(value.pageIndex) &&
    typeof value.color === "string" && value.color.trim().length > 0 &&
    isFiniteNumber(value.opacity) && value.opacity >= 0 && value.opacity <= 1 &&
    isNonnegativeInteger(value.createdAt) && isNonnegativeInteger(value.updatedAt))) return false;
  if (value.type === "pen" || value.type === "highlighter") {
    return isFiniteNumber(value.strokeWidth) && value.strokeWidth > 0 &&
      Array.isArray(value.points) && value.points.length > 0 && value.points.every(isPoint);
  }
  if (!allowObjects || !isPoint(value.position) || !isFiniteNumber(value.size) || value.size <= 0 || value.size > 1) return false;
  if (value.type === "symbol") return typeof value.glyph === "string" && /^[a-z0-9]+$/i.test(value.glyph) && value.glyph.length <= 100 &&
    (value.hairpinLength === undefined || (isHairpinGlyph(value.glyph) && isFiniteNumber(value.hairpinLength) && value.hairpinLength >= MIN_HAIRPIN_LENGTH - 1e-9 && value.hairpinLength <= 1)) &&
    (value.spanLength === undefined || (isSpanGlyph(value.glyph) && isFiniteNumber(value.spanLength) && value.spanLength >= MIN_SPAN_LENGTH - 1e-9 && value.spanLength <= 1));
  if (value.type === "text") {
    return typeof value.text === "string" && value.text.trim().length > 0 && value.text.length <= 500 &&
      (value.font === "system" || value.font === "serif" || value.font === "monospace");
  }
  return (
    value.type === "link" &&

    isNonnegativeInteger(
      value.targetPageIndex
    ) &&

    (
      value.appearance === "marker" ||
      value.appearance === "hotspot"
    ) &&

    (
      value.targetPosition === undefined ||
      isPoint(value.targetPosition)
    ) &&

    (
      value.marker === undefined ||
      isLinkMarker(value.marker)
    )
  );
}

export function validateAnnotationRecords(value: unknown, allowObjects = true): AnnotationRecord[] {
  if (!Array.isArray(value)) {
    throw new Error("The backup contains an invalid annotation collection.");
  }

  const musicIds = new Set<number>();
  return value.map((record: unknown, index) => {
    if (!isObject(record) ||
        !isNonnegativeInteger(record.musicId) || record.musicId === 0 ||
        musicIds.has(record.musicId) ||
        !isNonnegativeInteger(record.updatedAt) ||
        !Array.isArray(record.annotations) ||
        !record.annotations.every((item): item is Annotation => isAnnotation(item, allowObjects)) ||
        new Set(record.annotations.map((stroke) => stroke.id)).size !== record.annotations.length) {
      throw new Error(`Annotation record ${index + 1} is invalid or duplicated.`);
    }

    const layers = record.layers ?? defaultAnnotationLayers();
    if (!Array.isArray(layers) || layers.length === 0 || !layers.every((layer) => isObject(layer) && typeof layer.id === "string" && layer.id.length > 0 && typeof layer.name === "string" && layer.name.trim().length > 0 && typeof layer.visible === "boolean" && typeof layer.locked === "boolean") || new Set(layers.map(layer => layer.id)).size !== layers.length || !record.annotations.every(annotation => layers.some(layer => layer.id === annotationLayerId(annotation)))) {
      throw new Error(`Annotation layers for record ${index + 1} are invalid.`);
    }
    musicIds.add(record.musicId);
    return {
      musicId: record.musicId,
      updatedAt: record.updatedAt,
      annotations: record.annotations,
      ...(record.layers === undefined ? {} : { layers: layers as AnnotationLayer[] }),
    };
  });
}

export function countAnnotations(records: AnnotationRecord[]) {
  return {
    annotatedScoreCount: records.filter((record) => record.annotations.length > 0).length,
    annotationCount: records.reduce((count, record) => count + record.annotations.length, 0),
  };
}
