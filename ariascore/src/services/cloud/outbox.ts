import type { SQLiteDatabase } from "expo-sqlite";
import type { CloudRevision } from "./types";

export interface CloudScope {
  readonly provider: string;
  readonly accountId: string;
  readonly libraryId: string;
}

export function scopeKey(scope: CloudScope): string {
  if (!scope.provider || !scope.accountId || !scope.libraryId) {
    throw new Error("Incomplete cloud scope");
  }
  return JSON.stringify([scope.provider, scope.accountId, scope.libraryId]);
}

type Connection = Pick<SQLiteDatabase, "execAsync" | "runAsync" | "getAllAsync" | "getFirstAsync">;

export interface PendingRevision {
  readonly sequence: number;
  readonly revision: CloudRevision;
}

export async function createCloudOutbox(db: Connection): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS cloud_outbox (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL,
      revision_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      acknowledged INTEGER NOT NULL DEFAULT 0 CHECK (acknowledged IN (0, 1)),
      UNIQUE (scope, revision_id)
    );
    CREATE INDEX IF NOT EXISTS cloud_outbox_pending
      ON cloud_outbox(scope, acknowledged, sequence);
  `);
}

/**
 * Pass the same exclusive transaction used for the local domain mutation.
 * Acknowledged rows are retained for replay safety until a proven compaction
 * scheme exists. This module never advances a remote changes cursor.
 */
export class CloudOutbox {
  private readonly scope: string;

  constructor(private readonly db: Connection, scope: CloudScope) {
    this.scope = scopeKey(scope);
  }

  async enqueue(revision: CloudRevision): Promise<void> {
    if (!revision.revisionId) throw new Error("Missing revision ID");
    // Canonicalise JSON object keys for idempotency across serialisation order.
    const payload = canonicalJson(revision);
    await this.db.runAsync(
      `INSERT INTO cloud_outbox(scope, revision_id, payload) VALUES (?, ?, ?)
       ON CONFLICT(scope, revision_id) DO NOTHING`,
      this.scope, revision.revisionId, payload,
    );
    const stored = await this.db.getFirstAsync<{ payload: string }>(
      "SELECT payload FROM cloud_outbox WHERE scope = ? AND revision_id = ?",
      this.scope, revision.revisionId,
    );
    if (!stored || stored.payload !== payload) {
      throw new Error("Divergent duplicate cloud revision");
    }
  }

  async pending(limit = 100): Promise<PendingRevision[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new Error("Invalid outbox batch size");
    }
    const rows = await this.db.getAllAsync<{ sequence: number; payload: string }>(
      `SELECT sequence, payload FROM cloud_outbox
       WHERE scope = ? AND acknowledged = 0 ORDER BY sequence LIMIT ?`,
      this.scope, limit,
    );
    // Stored payloads originate from typed local producers. Remote wire data
    // still requires an independent runtime decoder before reaching this store.
    return rows.map((row) => ({ sequence: row.sequence, revision: JSON.parse(row.payload) as CloudRevision }));
  }

  async acknowledge(revisionId: string): Promise<boolean> {
    const result = await this.db.runAsync(
      "UPDATE cloud_outbox SET acknowledged = 1 WHERE scope = ? AND revision_id = ? AND acknowledged = 0",
      this.scope, revisionId,
    );
    return result.changes > 0;
  }
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    return "{" + Object.keys(record).sort().map((key) =>
      JSON.stringify(key) + ":" + canonicalJson(record[key]),
    ).join(",") + "}";
  }
  throw new Error("Non-JSON cloud revision value");
}
