import { recordScoreDeletion, pruneCloudSetlists, markDownloadRemoved, removeScoreRow } from "../scoreDeletion";
import type { SQLiteDatabase } from "expo-sqlite";
import { CLOUD_ID_TABLES, getCloudIdentity, migrateCloudIdentities } from "../localIdentity";
import { CloudOutbox, createCloudOutbox, scopeKey } from "../outbox";
import { createRevisionStore, RevisionStore } from "../revisionStore";
import { createLocalDeletionStore, deleteLocalEntity, isLocallyDeleted, clearLocalDeletion, applySetlistDeletions, missingCloudEntityIds } from "../localDeletion";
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

describe("explicit deletion intent",()=>{
  let raw:NativeDb;
  let db:SQLiteDatabase;
  const entity={kind:"setlist" as const,id:"list-a"};
  const payload={name:"Sunday",description:null,notes:null,entries:[],memberships:[],folders:[]};
  const original:CloudRevision={schemaVersion:1,entity,revisionId:"list-original",deviceId:"device-a",parentRevisionIds:[],operation:"put",value:payload};
  const deletion:CloudRevision={schemaVersion:1,entity,revisionId:"list-deleted",deviceId:"device-b",parentRevisionIds:["list-original"],operation:"delete"};
  const context={scope,device:"device-b",revisionId:"list-deleted"};
  beforeEach(async()=>{
    raw=new native!.DatabaseSync(":memory:");
    db=connection(raw);
    raw.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE music(id INTEGER PRIMARY KEY,cloud_id TEXT,uri TEXT);
      CREATE TABLE music_metadata(id INTEGER PRIMARY KEY);
      CREATE TABLE music_labels(music_id INTEGER);
      CREATE TABLE music_bookmarks(music_id INTEGER);
      CREATE TABLE music_settings(music_id INTEGER);
      CREATE TABLE setlist_progress(setlist_entry_id INTEGER);
      CREATE TABLE setlists(id INTEGER PRIMARY KEY,cloud_id TEXT,name TEXT,description TEXT,notes TEXT);
      CREATE TABLE music_setlists(id INTEGER PRIMARY KEY,cloud_id TEXT,music_id INTEGER REFERENCES music(id) ON DELETE CASCADE,setlist_id INTEGER REFERENCES setlists(id) ON DELETE CASCADE,position INTEGER,entry_title TEXT,notes TEXT,start_page INTEGER,end_page INTEGER,section_name TEXT);
      CREATE TABLE setlist_folders(id INTEGER PRIMARY KEY,cloud_id TEXT,name TEXT,parent_id INTEGER);
      CREATE TABLE setlist_folder_memberships(folder_id INTEGER,setlist_id INTEGER REFERENCES setlists(id) ON DELETE CASCADE);
      CREATE TABLE cloud_extra_baselines(scope TEXT,kind TEXT,cloud_id TEXT,revision_id TEXT,payload TEXT);
      INSERT INTO music VALUES(1,'score-a','file:///score.pdf');
      INSERT INTO setlists VALUES(1,'list-a','Sunday',NULL,NULL);`);
    await createRevisionStore(db);
    await createLocalDeletionStore(db);
    await new RevisionStore(db,scope).record(original);
    await db.runAsync("INSERT INTO cloud_extra_baselines VALUES(?,?,?,?,?)",scopeKey(scope),"setlist","list-a",original.revisionId,JSON.stringify(payload));
  });
  afterEach(()=>raw.close());
  it("removes only the download and retains associated rows and cloud head",async()=>{
    raw.exec("INSERT INTO music_bookmarks VALUES(1); INSERT INTO music_setlists VALUES(1,'entry-a',1,1,0,NULL,NULL,NULL,NULL,NULL)");
    await new RevisionStore(db,scope).record(revision());
    await db.withExclusiveTransactionAsync(tx=>markDownloadRemoved(tx,"score-a",1,"file:///score.pdf"));
    expect(await db.getFirstAsync("SELECT uri FROM music WHERE id=1")).toEqual({uri:""});
    expect(await db.getFirstAsync("SELECT * FROM music_bookmarks WHERE music_id=1")).not.toBeNull();
    expect(await db.getFirstAsync("SELECT * FROM music_setlists WHERE music_id=1")).not.toBeNull();
    expect(await isLocallyDeleted(db,"score","score-a")).toBe(true);
    expect(await new CloudOutbox(db,scope).pending()).toEqual([]);
  });
  it("journals score and supplement tombstones and prunes only its setlist entries",async()=>{
    const store=new RevisionStore(db,scope);
    await store.record(revision());
    await store.record({...revision("bookmark-original"),entity:{kind:"score-bookmarks",id:"score-a"}});
    const entry={id:"entry-a",scoreId:"score-a",position:0,title:null,notes:null,start:null,end:null};
    await store.record({...original,revisionId:"list-with-scores",parentRevisionIds:[original.revisionId],value:{...payload,entries:[entry,{...entry,id:"entry-b",scoreId:"score-b",position:1},{...entry,id:"entry-c",position:2}]}});
    let counter=0;const makeId=()=> "new-"+(++counter);
    await expect(recordScoreDeletion(db,scope,"score-a","stale","device-b",makeId)).rejects.toThrow("Cloud score changed");
    await db.withExclusiveTransactionAsync(async tx=>{
      await recordScoreDeletion(tx,scope,"score-a","revision-a","device-b",makeId);
      await pruneCloudSetlists(tx,scope,"device-b",makeId);
    });
    const queued=(await new CloudOutbox(db,scope).pending()).map(x=>x.revision);
    expect(queued.filter(x=>x.operation==="delete").map(x=>x.entity.kind).sort()).toEqual(["score","score-bookmarks"]);
    const head=await store.resolve(entity);
    expect(head.status==="current"&&head.head.operation==="put"&&head.head.value).toEqual({...payload,entries:[{...entry,id:"entry-b",scoreId:"score-b",position:1}]});
  });
  it("cleans linked rows even on connections with foreign keys disabled",async()=>{
    raw.exec("PRAGMA foreign_keys=OFF; INSERT INTO music_bookmarks VALUES(1); INSERT INTO music_setlists VALUES(1,'entry-a',1,1,0,NULL,NULL,NULL,NULL,NULL); INSERT INTO setlist_progress VALUES(1)");
    await db.withExclusiveTransactionAsync(tx=>removeScoreRow(tx,1));
    for(const table of ["music","music_bookmarks","music_setlists","setlist_progress"])
      expect(await db.getFirstAsync("SELECT * FROM "+table)).toBeNull();
    expect(await db.getFirstAsync("SELECT * FROM setlists")).not.toBeNull();
  });
  it("retains a local score removal across reconnect and allows explicit restoration",async()=>{
    await new RevisionStore(db,scope).record(revision());
    await deleteLocalEntity(db,"score",1);
    expect(await missingCloudEntityIds(db,scope,"score")).toEqual([]);
    expect(await isLocallyDeleted(connection(raw),"score","score-a")).toBe(true);
    expect(await db.getFirstAsync("SELECT * FROM music WHERE id=1")).toBeNull();
    expect(await new CloudOutbox(db,scope).pending()).toEqual([]);
    await clearLocalDeletion(db,"score","score-a");
    expect(await missingCloudEntityIds(db,scope,"score")).toEqual([{entity_id:"score-a"}]);
    expect(await isLocallyDeleted(db,"score","score-a")).toBe(false);
  });
  it("records a synced setlist deletion in the durable outbox atomically",async()=>{
    await deleteLocalEntity(db,"setlist",1,context);
    expect(await db.getFirstAsync("SELECT * FROM setlists WHERE id=1")).toBeNull();
    expect(await isLocallyDeleted(db,"setlist","list-a")).toBe(true);
    expect((await new CloudOutbox(connection(raw),scope).pending()).map(x=>x.revision)).toEqual([deletion]);
    expect(await new RevisionStore(db,scope).resolve(entity)).toEqual({status:"current",head:deletion});
  });
  it("does not erase a concurrent cloud edit",async()=>{
    await new RevisionStore(db,scope).record({...original,revisionId:"list-edited",parentRevisionIds:[original.revisionId],value:{...payload,name:"Changed"}});
    await deleteLocalEntity(db,"setlist",1,context);
    expect((await new RevisionStore(db,scope).resolve(entity)).status).toBe("conflict");
  });
  it("applies a confirmed remote delete but retains library scores",async()=>{
    await new RevisionStore(db,scope).record(deletion);
    expect(await applySetlistDeletions(db,scope)).toEqual({changed:1,needsReview:0});
    expect(await db.getFirstAsync("SELECT * FROM setlists WHERE id=1")).toBeNull();
    expect(await db.getFirstAsync("SELECT * FROM music WHERE id=1")).not.toBeNull();
  });
  it("preserves an unsynced local setlist edit when another device deletes it",async()=>{
    raw.exec("UPDATE setlists SET name='Local edit' WHERE id=1");
    await new RevisionStore(db,scope).record(deletion);
    expect(await applySetlistDeletions(db,scope)).toEqual({changed:0,needsReview:1});
    expect(await db.getFirstAsync("SELECT * FROM setlists WHERE id=1")).not.toBeNull();
  });
  it("prevents a score deletion from silently removing synced setlist entries",async()=>{
    raw.exec("INSERT INTO music_setlists VALUES(1,'entry-a',1,1,0,NULL,NULL,NULL,NULL,NULL)");
    await expect(deleteLocalEntity(db,"score",1)).rejects.toThrow("Remove this score from its setlists first");
    expect(await isLocallyDeleted(db,"score","score-a")).toBe(false);
    expect(await db.getFirstAsync("SELECT * FROM music_setlists WHERE id=1")).not.toBeNull();
  });
  it("suppresses a local setlist deletion with no connected scope without publishing a tombstone",async()=>{
    await deleteLocalEntity(db,"setlist",1);
    expect(await missingCloudEntityIds(db,scope,"setlist")).toEqual([]);
    expect(await isLocallyDeleted(db,"setlist","list-a")).toBe(true);
    expect(await new CloudOutbox(db,scope).pending()).toEqual([]);
  });
});
