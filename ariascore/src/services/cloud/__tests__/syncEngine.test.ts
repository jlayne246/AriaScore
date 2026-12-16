import type { SQLiteDatabase } from "expo-sqlite";
import { CloudOutbox } from "../outbox";
import { createRevisionStore, RevisionStore } from "../revisionStore";
import { decodeRevision } from "../revisionCodec";
import { SyncEngine, type RevisionFiles } from "../syncEngine";
import { MemoryCloudLibrary, MemoryCloudProvider } from "../testing/MemoryCloudProvider";
import type { CloudRevision } from "../types";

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


const scope = { provider: "memory", accountId: "a", libraryId: "library" };
const entity = { kind: "score" as const, id: "score-a" };
function revision(id: string, parents: string[] = [], device = "a"): CloudRevision {
  return { schemaVersion: 1, entity, revisionId: id, parentRevisionIds: parents, deviceId: device,
    operation: "put", value: { title: id } };
}

class TestFiles implements RevisionFiles {
  readonly data = new Map<string, Uint8Array>();
  private sequence = 0;
  async allocate() { return "temp-" + ++this.sequence; }
  async writeText(uri: string, text: string) { this.data.set(uri, Uint8Array.from(Buffer.from(text))); }
  async readText(uri: string, maxBytes: number) {
    const bytes = this.data.get(uri);
    if (!bytes || bytes.length > maxBytes) throw new Error("Unavailable or too large");
    return Buffer.from(bytes).toString("utf8");
  }
  async remove(uri: string) { this.data.delete(uri); }
}

describe("cloud sync engine", () => {
  let cloud: MemoryCloudLibrary;
  let opened: NativeDb[];
  beforeEach(() => { cloud = new MemoryCloudLibrary(); opened = []; });
  afterEach(() => { for (const raw of opened) raw.close(); });

  async function device() {
    if (!native) throw new Error("Tests require Node SQLite");
    const raw = new native.DatabaseSync(":memory:");
    opened.push(raw);
    const db = connection(raw);
    await createRevisionStore(db);
    const files = new TestFiles();
    const provider = new MemoryCloudProvider(cloud, files.data, 1);
    return { db, files, provider, store: new RevisionStore(db, scope),
      engine: new SyncEngine(db, scope, provider, files),
      local: (rev: CloudRevision) => db.withExclusiveTransactionAsync(async (tx) => {
        await new RevisionStore(tx, scope).recordLocal(rev);
      }) };
  }

  it("bootstraps a new device from existing remote revisions, then converges concurrent offline edits", async () => {
    const a = await device();
    await a.local(revision("base"));
    await a.engine.sync();
    const b = await device();
    await b.engine.sync();
    expect(await b.store.resolve(entity)).toEqual({ status: "current", head: revision("base") });
    await a.local(revision("edit-a", ["base"]));
    await b.local(revision("edit-b", ["base"], "b"));
    await a.engine.sync();
    await b.engine.sync();
    await a.engine.sync();
    const conflict = { status: "conflict", heads: [revision("edit-a", ["base"]), revision("edit-b", ["base"], "b")] };
    expect(await a.store.resolve(entity)).toEqual(conflict);
    expect(await b.store.resolve(entity)).toEqual(conflict);
    await b.local(revision("merged", ["edit-a", "edit-b"], "b"));
    await b.engine.sync();
    await a.engine.sync();
    expect(await a.store.resolve(entity)).toEqual({ status: "current", head: revision("merged", ["edit-a", "edit-b"], "b") });
    expect(a.files.data.size).toBe(0);
    expect(b.files.data.size).toBe(0);
  });

  it("resumes bounded bootstrap and replays changes without duplicate revisions", async () => {
    const a = await device();
    await a.local(revision("base"));
    await a.local(revision("second", ["base"]));
    await a.engine.sync();
    const b = await device();
    expect((await b.engine.sync({ pageLimit: 1 })).morePull).toBe(true);
    const resumed = new SyncEngine(b.db, scope, b.provider, b.files);
    await a.local(revision("third", ["second"]));
    await a.engine.sync();
    await resumed.sync();
    expect((await b.store.revisions(entity)).length).toBe(3);
    expect(await b.store.resolve(entity)).toEqual({ status: "current", head: revision("third", ["second"]) });
    await b.store.clearCheckpoint();
    await resumed.sync();
    expect((await b.store.revisions(entity)).length).toBe(3);
  });

  it("keeps unacknowledged work on failure and retries immutable publication", async () => {
    const a = await device();
    await a.local(revision("base"));
    const upload = a.provider.createImmutableObject.bind(a.provider);
    const spy = jest.spyOn(a.provider, "createImmutableObject").mockImplementationOnce(async (...args) => {
      await upload(...args);
      throw new Error("Lost response");
    });
    await expect(a.engine.sync()).rejects.toThrow("Lost response");
    expect((await new CloudOutbox(a.db, scope).pending()).length).toBe(1);
    spy.mockRestore();
    await a.engine.sync();
    expect(cloud.objects.size).toBe(1);
    expect(await new CloudOutbox(a.db, scope).pending()).toEqual([]);
  });

  it("does not advance past a malformed remote revision", async () => {
    const a = await device();
    await a.engine.sync();
    const before = await a.store.checkpoint();
    const path = await a.files.allocate();
    await a.files.writeText(path, '{"bad":true}');
    await a.provider.createImmutableObject("revision-bad.json", path, "application/json");
    await a.files.remove(path);
    await expect(a.engine.sync()).rejects.toThrow("Invalid cloud revision");
    expect(await a.store.checkpoint()).toEqual(before);
    expect(await a.store.revisions(entity)).toEqual([]);
  });

  it("records transport removal without deleting an entity", async () => {
    const a = await device();
    await a.local(revision("base"));
    await a.engine.sync();
    cloud.objects.delete("revision-base.json");
    cloud.changes.push({ type: "removed", id: "revision-base.json" });
    await a.engine.sync();
    expect(await a.store.remoteRemovals()).toEqual(["revision-base.json"]);
    expect(await a.store.resolve(entity)).toEqual({ status: "current", head: revision("base") });
  });

  it("does not start a second worker for the same scope", async () => {
    const a = await device();
    const running = a.engine.sync();
    await expect(a.engine.sync()).rejects.toThrow("Sync already running");
    await running;
  });
});

describe("wire revision validation", () => {
  it("accepts a valid revision and rejects unknown schemas and operations", () => {
    expect(decodeRevision(JSON.stringify(revision("a")))).toEqual(revision("a"));
    expect(() => decodeRevision(JSON.stringify({ ...revision("a"), schemaVersion: 2 }))).toThrow();
    expect(() => decodeRevision(JSON.stringify({ ...revision("a"), operation: "delete" }))).toThrow();
    expect(() => decodeRevision(JSON.stringify(revision("a", ["a"])))).toThrow();
  });
  it("rejects unsafe keys and wrong entity kinds", () => {
    expect(() => decodeRevision(JSON.stringify({ ...revision("a"), entity: { kind: "unknown", id: "x" } }))).toThrow();
    expect(() => decodeRevision(JSON.stringify(revision("a")).replace('{"title":"a"}', '{"__proto__":{}}'))).toThrow();
  });
});
