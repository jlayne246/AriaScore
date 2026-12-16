import type { SQLiteDatabase } from "expo-sqlite";
import { CloudOutbox, createCloudOutbox, scopeKey, type CloudScope } from "./outbox";
import { canonicalJson, decodeRevision } from "./revisionCodec";
import { resolveRevisionHeads, type RevisionResolution } from "./revisionHeads";
import type { CloudRevision, EntityKey } from "./types";

type Connection = Pick<SQLiteDatabase, "execAsync" | "runAsync" | "getAllAsync" | "getFirstAsync">;
export type PullCheckpoint =
  | { phase: "bootstrap"; startCursor: string; pageToken?: string }
  | { phase: "changes"; cursor: string };

export async function createRevisionStore(db: Connection): Promise<void> {
  await createCloudOutbox(db);
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS cloud_revisions (
      scope TEXT NOT NULL, revision_id TEXT NOT NULL,
      entity_kind TEXT NOT NULL, entity_id TEXT NOT NULL, payload TEXT NOT NULL,
      PRIMARY KEY(scope, revision_id)
    );
    CREATE INDEX IF NOT EXISTS cloud_revisions_entity
      ON cloud_revisions(scope, entity_kind, entity_id);
    CREATE TABLE IF NOT EXISTS cloud_pull_checkpoint (
      scope TEXT PRIMARY KEY, checkpoint TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cloud_remote_removals (
      scope TEXT NOT NULL, object_id TEXT NOT NULL, PRIMARY KEY(scope, object_id)
    );
  `);
}

/** Durable revision journal, not the live catalogue. No domain changes applied. */
export class RevisionStore {
  private readonly key: string;
  constructor(private readonly db: Connection, private readonly scope: CloudScope) {
    this.key = scopeKey(scope);
  }

  async record(revision: CloudRevision): Promise<void> {
    const payload = canonicalJson(revision);
    decodeRevision(payload);
    await this.db.runAsync(
      `INSERT INTO cloud_revisions(scope, revision_id, entity_kind, entity_id, payload)
       VALUES (?, ?, ?, ?, ?) ON CONFLICT(scope, revision_id) DO NOTHING`,
      this.key, revision.revisionId, revision.entity.kind, revision.entity.id, payload,
    );
    const existing = await this.db.getFirstAsync<{ payload: string }>(
      "SELECT payload FROM cloud_revisions WHERE scope=? AND revision_id=?", this.key, revision.revisionId,
    );
    if (existing?.payload !== payload) throw new Error("Divergent duplicate cloud revision");
  }

  /** Caller MUST supply a transaction, so journal and queue commit together. */
  async recordLocal(revision: CloudRevision): Promise<void> {
    await this.record(revision);
    await new CloudOutbox(this.db, this.scope).enqueue(revision);
  }

  async revisions(entity: EntityKey): Promise<CloudRevision[]> {
    const rows = await this.db.getAllAsync<{ payload: string }>(
      "SELECT payload FROM cloud_revisions WHERE scope=? AND entity_kind=? AND entity_id=?",
      this.key, entity.kind, entity.id,
    );
    return rows.map((row) => decodeRevision(row.payload));
  }

  async resolve(entity: EntityKey): Promise<RevisionResolution> {
    return resolveRevisionHeads(await this.revisions(entity));
  }

  async checkpoint(): Promise<PullCheckpoint | null> {
    const row = await this.db.getFirstAsync<{ checkpoint: string }>(
      "SELECT checkpoint FROM cloud_pull_checkpoint WHERE scope=?", this.key,
    );
    return row ? JSON.parse(row.checkpoint) as PullCheckpoint : null;
  }

  async saveCheckpoint(checkpoint: PullCheckpoint): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO cloud_pull_checkpoint(scope, checkpoint) VALUES (?, ?)
       ON CONFLICT(scope) DO UPDATE SET checkpoint=excluded.checkpoint`,
      this.key, JSON.stringify(checkpoint),
    );
  }

  /** Explicit rescan; keep journal and outbox. Never infer entity deletion. */
  async clearCheckpoint(): Promise<void> {
    await this.db.runAsync("DELETE FROM cloud_pull_checkpoint WHERE scope=?", this.key);
  }

  async recordRemoval(objectId: string): Promise<void> {
    await this.db.runAsync(
      "INSERT INTO cloud_remote_removals(scope, object_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
      this.key, objectId,
    );
  }

  async remoteRemovals(): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ object_id: string }>(
      "SELECT object_id FROM cloud_remote_removals WHERE scope=? ORDER BY object_id", this.key,
    );
    return rows.map((row) => row.object_id);
  }
}
