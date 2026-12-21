import type { SQLiteDatabase } from "expo-sqlite";
import { RevisionStore } from "./revisionStore";
import { scopeKey, type CloudScope } from "./outbox";
import { decodeSetlist, readLocalSetlist, sameSetlist } from "./setlistPayload";

type Kind = "score" | "setlist";
type Connection = Pick<SQLiteDatabase, "execAsync" | "getFirstAsync" | "getAllAsync" | "runAsync">;
const tables = {score:"music",setlist:"setlists"} as const;

export async function createLocalDeletionStore(db: Connection) {
  await db.execAsync(`CREATE TABLE IF NOT EXISTS cloud_local_deletions (
    kind TEXT NOT NULL, cloud_id TEXT NOT NULL, PRIMARY KEY(kind,cloud_id)
  );`);
}
export async function isLocallyDeleted(db: Connection, kind: Kind, id: string) {
  return !!await db.getFirstAsync("SELECT 1 FROM cloud_local_deletions WHERE kind=? AND cloud_id=?",kind,id);
}
/** Only genuinely missing cloud entities are eligible for automatic import. */
export async function missingCloudEntityIds(db:Connection,scope:CloudScope,kind:Kind){
  return db.getAllAsync<{entity_id:string}>(`SELECT DISTINCT entity_id FROM cloud_revisions r
    WHERE scope=? AND entity_kind=? AND NOT EXISTS (SELECT 1 FROM ${tables[kind]} l WHERE l.cloud_id=r.entity_id)
    AND NOT EXISTS (SELECT 1 FROM cloud_local_deletions d WHERE d.kind=? AND d.cloud_id=r.entity_id)
    ORDER BY entity_id`,scopeKey(scope),kind,kind);
}
export async function clearLocalDeletion(db: Connection, kind: Kind, id: string) {
  await db.runAsync("DELETE FROM cloud_local_deletions WHERE kind=? AND cloud_id=?",kind,id);
}

/** Explicit user deletion only. Record the intent atomically with the row removal.
 * A missing row alone is never evidence of deletion (new device, restore, etc.). */
export async function deleteLocalEntity(db: SQLiteDatabase,kind: Kind,id: number,
  cloud?: {scope:CloudScope;device:string;revisionId:string}): Promise<void> {
  await createLocalDeletionStore(db);
  await db.withExclusiveTransactionAsync(async tx=>{
    const table=tables[kind];
    const columns=await tx.getAllAsync<{name:string}>(`PRAGMA table_info(${table})`);
    const row=columns.some(c=>c.name==="cloud_id")?
      await tx.getFirstAsync<{cloud_id:string|null}>(`SELECT cloud_id FROM ${table} WHERE id=?`,id):null;
    const cloudId=row?.cloud_id;
    if(cloudId){
      // A local removal must not silently publish cascaded setlist entry removals.
      if(kind==="score"&&await tx.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type='table' AND name='cloud_extra_baselines'")&&
        await tx.getFirstAsync("SELECT 1 FROM music_setlists e JOIN setlists s ON s.id=e.setlist_id JOIN cloud_extra_baselines b ON b.cloud_id=s.cloud_id AND b.kind='setlist' WHERE e.music_id=? LIMIT 1",id))
        throw Error("Remove this score from its setlists first. Deleting it now would also change those setlists on other devices.");
      await tx.runAsync("INSERT OR IGNORE INTO cloud_local_deletions(kind,cloud_id) VALUES (?,?)",kind,cloudId);
      if(kind==="setlist"&&cloud){
        const exists=await tx.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type='table' AND name='cloud_extra_baselines'");
        const base=exists?await tx.getFirstAsync<{revision_id:string}>("SELECT revision_id FROM cloud_extra_baselines WHERE scope=? AND kind='setlist' AND cloud_id=?",scopeKey(cloud.scope),cloudId):null;
        if(base){
          const store=new RevisionStore(tx,cloud.scope);
          const entity={kind,id:cloudId};
          const head=await store.resolve(entity);
          // Parent the delete at the last synchronized revision, not an unseen
          // competing edit. The revision graph then preserves both branches.
          if(!(head.status==="current"&&head.head.operation==="delete")){
            const revisions=await store.revisions(entity);
            if(!revisions.some(r=>r.revisionId===base.revision_id))throw Error("Setlist sync history is incomplete; refresh and retry.");
            await store.recordLocal({schemaVersion:1,entity,revisionId:cloud.revisionId,deviceId:cloud.device,parentRevisionIds:[base.revision_id],operation:"delete"});
          }
        }
      }
    }
    await tx.runAsync(`DELETE FROM ${table} WHERE id=?`,id);
  });
}

/** Apply confirmed remote setlist deletes only when the local payload is still
 * the exact synchronized version. Never delete unsynced edits or scores. */
export async function applySetlistDeletions(db:SQLiteDatabase,scope:CloudScope):Promise<{changed:number;needsReview:number}>{
  let changed=0,needsReview=0;
  const rows=await db.getAllAsync<{id:number;cloud_id:string}>(`SELECT DISTINCT s.id,s.cloud_id FROM setlists s
    JOIN cloud_revisions r ON r.entity_id=s.cloud_id
    WHERE r.scope=? AND r.entity_kind='setlist' AND json_extract(r.payload,'$.operation')='delete'`,scopeKey(scope));
  for(const row of rows){
    try{await db.withExclusiveTransactionAsync(async tx=>{
      const store=new RevisionStore(tx,scope);
      const head=await store.resolve({kind:"setlist",id:row.cloud_id});
      if(head.status!=="current"||head.head.operation!=="delete")return;
      const base=await tx.getFirstAsync<{revision_id:string;payload:string}>("SELECT revision_id,payload FROM cloud_extra_baselines WHERE scope=? AND kind='setlist' AND cloud_id=?",scopeKey(scope),row.cloud_id);
      const still=await tx.getFirstAsync("SELECT 1 FROM setlists WHERE id=? AND cloud_id=?",row.id,row.cloud_id);
      if(!still)return;
      if(!base||!head.head.parentRevisionIds.includes(base.revision_id)||!sameSetlist(await readLocalSetlist(tx,row.id),decodeSetlist(JSON.parse(base.payload)))){
        needsReview++;return;
      }
      await tx.runAsync("DELETE FROM setlists WHERE id=?",row.id);
      changed++;
    });}catch{needsReview++;}
  }
  return {changed,needsReview};
}
