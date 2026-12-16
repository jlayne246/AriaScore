import { CLOUD_PROTOCOL_VERSION, type CloudEntityKind, type CloudRevision, type JsonValue } from "./types";

const kinds = new Set<CloudEntityKind>([
  "score", "metadata", "label", "score-label", "setlist", "setlist-folder",
  "setlist-folder-membership", "setlist-entry", "bookmark", "annotation",
  "annotation-layer", "annotation-layer-order", "reader-progress", "setlist-progress", "practice-record", "annotation-document", "score-bookmarks", "score-labels",
]);

// Bound JSON parsing and recursion before accepting data from the cloud.
// Domain-specific value validation must still happen before applying to the library.
export const MAX_REVISION_CHARS = 2_000_000;
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function identity(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
function json(value: unknown, depth = 0): value is JsonValue {
  if (depth > 64) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => json(item, depth + 1));
  return record(value) && Object.keys(value).every((key) =>
    key !== "__proto__" && key !== "constructor" && key !== "prototype" && json(value[key], depth + 1));
}
function exactKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).length === allowed.length && allowed.every((key) =>
    Object.prototype.hasOwnProperty.call(value, key));
}
export function decodeRevision(text: string): CloudRevision {
  if (text.length > MAX_REVISION_CHARS) throw new Error("Cloud revision too large");
  const value: unknown = JSON.parse(text);
  if (!record(value) || value.schemaVersion !== CLOUD_PROTOCOL_VERSION ||
      !record(value.entity) || !exactKeys(value.entity, ["kind", "id"]) ||
      !kinds.has(value.entity.kind as CloudEntityKind) || !identity(value.entity.id) ||
      !identity(value.revisionId) || !identity(value.deviceId) ||
      !Array.isArray(value.parentRevisionIds) || value.parentRevisionIds.length > 1024 ||
      !value.parentRevisionIds.every(identity) ||
      new Set(value.parentRevisionIds).size !== value.parentRevisionIds.length ||
      value.parentRevisionIds.includes(value.revisionId)) {
    throw new Error("Invalid cloud revision envelope");
  }
  const base = ["schemaVersion", "entity", "revisionId", "parentRevisionIds", "deviceId", "operation"];
  if (value.operation === "put" && exactKeys(value, [...base, "value"]) && json(value.value)) {
    return value as unknown as CloudRevision;
  }
  if (value.operation === "delete" && exactKeys(value, base)) return value as unknown as CloudRevision;
  throw new Error("Invalid cloud revision operation or payload");
}

export function canonicalJson(value: unknown, depth = 0): string {
  if (depth > 64) throw new Error("Cloud JSON too deeply nested");
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((item) => canonicalJson(item, depth + 1)).join(",") + "]";
  if (record(value)) return "{" + Object.keys(value).sort().map((key) =>
    JSON.stringify(key) + ":" + canonicalJson(value[key], depth + 1)).join(",") + "}";
  throw new Error("Non-JSON cloud revision value");
}

export function revisionObjectName(revisionId: string): string {
  if (!identity(revisionId)) throw new Error("Invalid revision ID");
  return "revision-" + revisionId + ".json";
}
