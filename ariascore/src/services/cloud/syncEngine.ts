import type { SQLiteDatabase } from "expo-sqlite";
import { CloudOutbox, scopeKey, type CloudScope } from "./outbox";
import { RevisionStore, type PullCheckpoint } from "./revisionStore";
import { canonicalJson, decodeRevision, MAX_REVISION_CHARS, revisionObjectName } from "./revisionCodec";
import type { CloudRevision, CloudStorageProvider, RemoteObject } from "./types";

/** Adapter must enforce byte limits before reading remote data into memory.
 * Temporary paths must be unique and private; cleanup must be idempotent.
 */
export interface RevisionFiles {
  allocate(): Promise<string>;
  writeText(uri: string, text: string): Promise<void>;
  readText(uri: string, maxBytes: number): Promise<string>;
  remove(uri: string): Promise<void>;
}

export interface SyncResult {
  readonly pushed: number;
  readonly pulled: number;
  readonly morePull: boolean;
  readonly morePush: boolean;
}

// Prevent parallel workers in this JS process for a database/scope.
// A future lifecycle coordinator must also serialize account changes and reset.
const active = new WeakMap<SQLiteDatabase, Set<string>>();
const MAX_REVISION_BYTES = MAX_REVISION_CHARS * 4;

export class SyncEngine {
  constructor(
    private readonly db: SQLiteDatabase,
    private readonly scope: CloudScope,
    private readonly provider: CloudStorageProvider,
    private readonly files: RevisionFiles,
  ) {}

  async sync(options: { pushLimit?: number; pageLimit?: number } = {}): Promise<SyncResult> {
    const pushLimit = options.pushLimit ?? 100;
    const pageLimit = options.pageLimit ?? 10;
    if (!Number.isInteger(pageLimit) || pageLimit < 1 || pageLimit > 100 ||
        !Number.isInteger(pushLimit) || pushLimit < 1 || pushLimit > 1000) {
      throw new Error("Invalid sync batch limits");
    }
    const key = scopeKey(this.scope);
    let locks = active.get(this.db);
    if (!locks) { locks = new Set(); active.set(this.db, locks); }
    if (locks.has(key)) throw new Error("Sync already running");
    locks.add(key);
    try {
      const outbox = new CloudOutbox(this.db, this.scope);
      let pushed = 0;
      for (const item of await outbox.pending(pushLimit)) {
        const revision = item.revision;
        const uri = await this.files.allocate();
        try {
          await this.files.writeText(uri, canonicalJson(revision));
          await this.provider.createImmutableObject(revisionObjectName(revision.revisionId), uri, "application/json");
          // If interrupted before acknowledgement, immutable retry is safe.
          await outbox.acknowledge(revision.revisionId);
          pushed++;
        } finally { await this.files.remove(uri); }
      }

      const store = new RevisionStore(this.db, this.scope);
      let checkpoint = await store.checkpoint();
      if (!checkpoint) {
        checkpoint = { phase: "bootstrap", startCursor: await this.provider.getStartCursor() };
        await this.db.withExclusiveTransactionAsync(async (tx) => {
          await new RevisionStore(tx, this.scope).saveCheckpoint(checkpoint!);
        });
      }

      let pulled = 0;
      let morePull = true;
      for (let page = 0; page < pageLimit && morePull; page++) {
        let objects: readonly RemoteObject[];
        let removals: string[] = [];
        let next: PullCheckpoint;
        if (checkpoint.phase === "bootstrap") {
          const listing = await this.provider.listObjects(checkpoint.pageToken);
          objects = listing.objects;
          if (listing.nextPageToken !== undefined && listing.nextPageToken === checkpoint.pageToken) {
            throw new Error("Bootstrap cursor did not advance");
          }
          next = listing.nextPageToken === undefined
            ? { phase: "changes", cursor: checkpoint.startCursor }
            : { ...checkpoint, pageToken: listing.nextPageToken };
          // Always replay changes from the pre-enumeration cursor.
          morePull = true;
        } else {
          const listing = await this.provider.listChanges(checkpoint.cursor);
          if (listing.hasMore && listing.nextCursor === checkpoint.cursor) throw new Error("Changes cursor did not advance");
          objects = listing.changes.flatMap((change) => change.type === "upsert" ? [change.object] : []);
          removals = listing.changes.flatMap((change) => change.type === "removed" ? [change.id] : []);
          next = { phase: "changes", cursor: listing.nextCursor };
          morePull = listing.hasMore;
        }
        // Network outside SQLite transaction; entire page committed or none.
        const revisions: CloudRevision[] = [];
        for (const object of objects) {
          const revision = await this.readRevision(object);
          if (revision) revisions.push(revision);
        }
        await this.db.withExclusiveTransactionAsync(async (tx) => {
          const journal = new RevisionStore(tx, this.scope);
          for (const revision of revisions) await journal.record(revision);
          for (const id of removals) await journal.recordRemoval(id);
          await journal.saveCheckpoint(next);
        });
        pulled += revisions.length;
        checkpoint = next;
      }
      return { pushed, pulled, morePull, morePush: (await outbox.pending(1)).length > 0 };
    } finally { locks.delete(key); }
  }

  private async readRevision(object: RemoteObject): Promise<CloudRevision | null> {
    if (!object.name.startsWith("revision-") || !object.name.endsWith(".json")) return null;
    if (object.sizeBytes !== undefined && object.sizeBytes > MAX_REVISION_BYTES) throw new Error("Cloud revision too large");
    const uri = await this.files.allocate();
    try {
      await this.provider.downloadObject(object.id, uri);
      const revision = decodeRevision(await this.files.readText(uri, MAX_REVISION_BYTES));
      if (revisionObjectName(revision.revisionId) !== object.name) throw new Error("Remote revision name mismatch");
      return revision;
    } finally { await this.files.remove(uri); }
  }
}
