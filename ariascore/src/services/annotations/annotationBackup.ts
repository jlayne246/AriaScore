import type { StrokeAnnotation } from "./types";

export interface AnnotationRecord {
  musicId: number;
  updatedAt: number;
  annotations: StrokeAnnotation[];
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

function isStroke(value: unknown): value is StrokeAnnotation {
  return isObject(value) &&
    typeof value.id === "string" && value.id.length > 0 &&
    (value.type === "pen" || value.type === "highlighter") &&
    isNonnegativeInteger(value.pageIndex) &&
    typeof value.color === "string" && value.color.trim().length > 0 &&
    isFiniteNumber(value.opacity) && value.opacity >= 0 && value.opacity <= 1 &&
    isFiniteNumber(value.strokeWidth) && value.strokeWidth > 0 &&
    isNonnegativeInteger(value.createdAt) && isNonnegativeInteger(value.updatedAt) &&
    Array.isArray(value.points) && value.points.length > 0 && value.points.every(isPoint);
}

export function validateAnnotationRecords(value: unknown): AnnotationRecord[] {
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
        !record.annotations.every(isStroke) ||
        new Set(record.annotations.map((stroke) => stroke.id)).size !== record.annotations.length) {
      throw new Error(`Annotation record ${index + 1} is invalid or duplicated.`);
    }

    musicIds.add(record.musicId);
    return {
      musicId: record.musicId,
      updatedAt: record.updatedAt,
      annotations: record.annotations,
    };
  });
}

export function countAnnotations(records: AnnotationRecord[]) {
  return {
    annotatedScoreCount: records.filter((record) => record.annotations.length > 0).length,
    annotationCount: records.reduce((count, record) => count + record.annotations.length, 0),
  };
}
