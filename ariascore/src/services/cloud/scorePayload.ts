import { validateScoreBlob, type ScoreBlob } from "./scoreBlob";
import { canonicalJson } from "./revisionCodec";
import type { JsonValue } from "./types";

export const metadataFields = ["documentType", "composer", "arranger", "editor", "publisher",
  "genre", "keySignature", "timeSignature"] as const;
type MetadataField = typeof metadataFields[number];
export type ScoreMetadata = Record<MetadataField, string | null> & { pageCount: number | null };
export interface ScorePayload {
  title: string;
  originalFilename: string;
  favourite: boolean;
  metadata: ScoreMetadata | null;
  blob: ScoreBlob;
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid cloud score data");
  return value as Record<string, unknown>;
}
function string(value: unknown, max = 2048): string {
  if (typeof value !== "string" || value.length > max || value.includes("\u0000")) throw new Error("Invalid cloud score text");
  return value;
}
export function decodeScorePayload(value: unknown): ScorePayload {
  const v = record(value);
  const title = string(v.title);
  if (!title.trim() || typeof v.favourite !== "boolean") throw new Error("Invalid cloud score title or favourite");
  let metadata: ScoreMetadata | null = null;
  if (v.metadata !== null) {
    const m = record(v.metadata);
    const fields = Object.fromEntries(metadataFields.map(key => [key, m[key] === null ? null : string(m[key])])) as Record<MetadataField, string | null>;
    const count = m.pageCount;
    if (count !== null && (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)) throw new Error("Invalid cloud page count");
    metadata = { ...fields, pageCount: count as number | null };
  }
  return { title, originalFilename: string(v.originalFilename), favourite: v.favourite, metadata, blob: validateScoreBlob(v.blob) };
}

export function scoreWireValue(payload: ScorePayload): JsonValue {
  return { ...payload, metadata: payload.metadata ? { ...payload.metadata } : null, blob: { ...payload.blob } };
}

/** Physical provider IDs can differ across devices even for identical bytes. */
export function sameScoreContent(a: ScorePayload, b: ScorePayload): boolean {
  const portable = (p: ScorePayload) => ({ ...p, blob: { sha256: p.blob.sha256, bytes: p.blob.bytes } });
  return canonicalJson(portable(a)) === canonicalJson(portable(b));
}
