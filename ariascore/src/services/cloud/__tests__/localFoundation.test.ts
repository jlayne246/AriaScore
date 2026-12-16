import type { SQLiteDatabase } from "expo-sqlite";
import { CLOUD_ID_TABLES, getCloudIdentity, migrateCloudIdentities } from "../localIdentity";
import { CloudOutbox, createCloudOutbox } from "../outbox";
import type { CloudRevision } from "../types";
import { MemoryCloudLibrary, MemoryCloudProvider } from "../testing/MemoryCloudProvider";

type Sql = string | number | null;
type NativeDb = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...args: Sql[]): { changes: number | bigint };
    get(...args: Sql[]): unknown;
    all(...args: Sql[]): unknown[];
  };
  close(): void;
};
const native = process.getBuiltinModule?.("node:sqlite") as
  { DatabaseSync: new (path: string) => NativeDb } | undefined;

function connection(raw: NativeDb): SQLiteDatabase {
  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, ...args: Sql[]) => {
      const result = raw.prepare(sql).run(...args);
      return { changes: Number(result.changes) };
    },
    getFirstAsync: async (sql: string, ...args: Sql[]) => raw.prepare(sql).get(...args) ?? null,
    getAllAsync: async (sql: string, ...args: Sql[]) => raw.prepare(sql).all(...args),
    withExclusiveTransactionAsync: async (task: (tx: unknown) => Promise<void>) => {
      raw.exec("BEGIN");
      try {
        await task(db);
        raw.exec("COMMIT");
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}

function setup(raw: NativeDb): void {
  for (const table of Object.values(CLOUD_ID_TABLES)) {
    raw.exec(`CREATE TABLE ${table} (id INTEGER PRIMARY KEY); INSERT INTO ${table}(id) VALUES (1);`);
  }
}
const scope = { provider: "memory", accountId: "account-a", libraryId: "library-a" };
function revision(id = "revision-a"): CloudRevision {
  return { schemaVersion: 1, entity: { kind: "score", id: "score-a" },
    revisionId: id, parentRevisionIds: [], deviceId: "device-a", operation: "put", value: { title: "Score" } };
}

describe("isolated local cloud foundation", () => {
  let raw: NativeDb;
  let db: SQLiteDatabase;
  beforeEach(() => {
    if (!native) throw new Error("Tests require Node's built-in SQLite");
    raw = new native.DatabaseSync(":memory:");
    db = connection(raw);
    setup(raw);
  });
  afterEach(() => raw?.close());

  it("backfills UUIDs once and allocates new identities on insertion", async () => {
    await migrateCloudIdentities(db);
    const original = await getCloudIdentity(db, "score", 1);
    expect(original).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await migrateCloudIdentities(db);
    expect(await getCloudIdentity(db, "score", 1)).toBe(original);
    raw.exec("INSERT INTO music(id) VALUES (2);");
    expect(await getCloudIdentity(db, "score", 2)).not.toBe(original);
    expect(await getCloudIdentity(db, "score", 2)).not.toBeNull();
  });

  it("does not reuse a cloud identity when an integer key is recycled", async () => {
    await migrateCloudIdentities(db);
    const original = await getCloudIdentity(db, "score", 1);
    raw.exec("DELETE FROM music WHERE id=1; INSERT INTO music(id) VALUES (1);");
    expect(await getCloudIdentity(db, "score", 1)).not.toBe(original);
  });

  it("assigns different identities on independently populated devices", async () => {
    const second = new native!.DatabaseSync(":memory:");
    try {
      setup(second);
      await migrateCloudIdentities(db);
      const other = connection(second);
      await migrateCloudIdentities(other);
      expect(await getCloudIdentity(db, "score", 1)).not.toBe(await getCloudIdentity(other, "score", 1));
    } finally {
      second.close();
    }
  });

  it("rolls back a partial migration when a required table is absent", async () => {
    raw.exec("DROP TABLE labels");
    await expect(migrateCloudIdentities(db)).rejects.toThrow("Missing identity source");
    const columns = raw.prepare("PRAGMA table_info(music)").all() as { name: string }[];
    expect(columns.map((column) => column.name)).not.toContain("cloud_id");
  });

  it("persists pending revisions across service recreation and isolates scopes", async () => {
    await createCloudOutbox(db);
    await new CloudOutbox(db, scope).enqueue(revision());
    const reopened = new CloudOutbox(connection(raw), scope);
    expect((await reopened.pending()).map((item) => item.revision)).toEqual([revision()]);
    const other = new CloudOutbox(db, { ...scope, accountId: "account-b" });
    expect(await other.pending()).toEqual([]);
    expect(await other.acknowledge("revision-a")).toBe(false);
    expect(await reopened.acknowledge("revision-a")).toBe(true);
    expect(await reopened.pending()).toEqual([]);
    await reopened.enqueue(revision());
    expect(await reopened.pending()).toEqual([]);
  });

  it("rejects divergent revision replays and retains ordered work", async () => {
    await createCloudOutbox(db);
    const outbox = new CloudOutbox(db, scope);
    await outbox.enqueue(revision());
    await outbox.enqueue(revision());
    await outbox.enqueue(revision("revision-b"));
    await expect(outbox.enqueue({ ...revision(), operation: "put", value: { title: "Different" } })).rejects.toThrow("Divergent duplicate");
    expect((await outbox.pending(1))[0].revision).toEqual(revision());
    await outbox.acknowledge("revision-a");
    expect((await outbox.pending())[0].revision).toEqual(revision("revision-b"));
  });

  it("rolls back domain mutation and outbox write together", async () => {
    await createCloudOutbox(db);
    await expect(db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync("INSERT INTO music(id) VALUES (2)");
      await new CloudOutbox(tx, scope).enqueue(revision());
      throw new Error("Interrupted mutation");
    })).rejects.toThrow("Interrupted mutation");
    expect(await new CloudOutbox(db, scope).pending()).toEqual([]);
    expect(raw.prepare("SELECT id FROM music WHERE id=2").get()).toBeUndefined();
  });
});

describe("simulated cloud transport", () => {
  it("shares remote objects across devices with offline retry and pagination", async () => {
    const cloud = new MemoryCloudLibrary(4);
    const source = new Map([["local-a", new Uint8Array([1, 2])], ["local-b", new Uint8Array([3, 4])]]);
    const target = new Map<string, Uint8Array>();
    const a = new MemoryCloudProvider(cloud, source, 1);
    const b = new MemoryCloudProvider(cloud, target, 1);
    const cursor = await b.getStartCursor();
    a.online = false;
    await expect(a.createImmutableObject("a", "local-a", "application/pdf")).rejects.toThrow("Offline");
    a.online = true;
    await a.createImmutableObject("a", "local-a", "application/pdf");
    await a.createImmutableObject("a", "local-a", "application/pdf");
    await a.createImmutableObject("b", "local-b", "application/pdf");
    const first = await b.listChanges(cursor);
    expect(first.changes).toHaveLength(1);
    expect(first.hasMore).toBe(true);
    const last = await b.listChanges(first.nextCursor);
    expect(last.changes).toHaveLength(1);
    expect(last.hasMore).toBe(false);
    await b.downloadObject("a", "temp");
    expect(target.get("temp")).toEqual(new Uint8Array([1, 2]));
    expect(await b.getQuota()).toEqual({ usedBytes: 4, limitBytes: 4 });
    await expect(a.createImmutableObject("c", "local-b", "application/pdf")).rejects.toThrow("Cloud storage full");
    await expect(a.createImmutableObject("a", "local-b", "application/pdf")).rejects.toThrow("collision");
  });
});
