import type { SQLiteDatabase } from "expo-sqlite";
import type { CloudScope } from "./outbox";
import { scopeKey } from "./outbox";
import { RevisionStore } from "./revisionStore";
import { decodeSetlist, setlistWireValue } from "./setlistPayload";
import type { CloudRevision } from "./types";

export const scoreSupplementKinds = ["annotation-document","score-bookmarks","score-labels"] as const;

/** Explicit cleanup also works on exclusive SQLite connections with foreign keys off. */
export async function removeScoreRow(tx:SQLiteDatabase,id:number){
  await tx.runAsync("DELETE FROM setlist_progress WHERE setlist_entry_id IN (SELECT id FROM music_setlists WHERE music_id=?)",id);
  for(const table of ["music_setlists","music_labels","music_bookmarks","music_settings"])
    await tx.runAsync("DELETE FROM "+table+" WHERE music_id=?",id);
  await tx.runAsync("DELETE FROM music_metadata WHERE id=?",id);
  await tx.runAsync("DELETE FROM music WHERE id=?",id);
}

export async function markDownloadRemoved(tx:SQLiteDatabase,id:string,localId:number,uri:string){
  const row=await tx.getFirstAsync<{id:number;uri:string}>("SELECT id,uri FROM music WHERE cloud_id=?",id);
  if(!row||row.id!==localId||row.uri!==uri)throw Error("Score changed; refresh.");
  await tx.runAsync("INSERT OR IGNORE INTO cloud_local_deletions(kind,cloud_id) VALUES ('score',?)",id);
  await tx.runAsync("UPDATE music SET uri='' WHERE id=?",localId);
}

/** The user must have explicitly confirmed the exact live version. Keep immutable
 * bytes and history; a tombstone, not deletion of shared Drive objects, is authoritative. */
export async function recordScoreDeletion(tx:SQLiteDatabase,scope:CloudScope,id:string,
  expectedRevision:string,device:string,newId:()=>string) {
  const store=new RevisionStore(tx,scope);
  const entity={kind:"score" as const,id};
  const head=await store.resolve(entity);
  if(head.status!=="current"||head.head.operation!=="put"||head.head.revisionId!==expectedRevision)
    throw Error("Cloud score changed; refresh and review before deleting.");
  const extras:CloudRevision[]=[];
  for(const kind of scoreSupplementKinds){
    const h=await store.resolve({kind,id});
    if(h.status==="conflict")throw Error("Score annotations, bookmarks or labels have competing versions. Resolve them first.");
    if(h.status==="current"&&h.head.operation==="put")extras.push({
      schemaVersion:1,entity:{kind,id},revisionId:newId(),deviceId:device,parentRevisionIds:[h.head.revisionId],operation:"delete"
    });
  }
  const rev:CloudRevision={schemaVersion:1,entity,revisionId:newId(),deviceId:device,parentRevisionIds:[expectedRevision],operation:"delete"};
  // All journal entries and the local deletion share a transaction.
  await store.recordLocal(rev);
  for(const extra of extras)await store.recordLocal(extra);
  return rev;
}

/** A setlist may retain references in its immutable history. Never import an
 * entry for a currently deleted score. Concurrent score edits remain conflicts. */
export async function withoutDeletedScores(db:SQLiteDatabase,scope:CloudScope,payload:ReturnType<typeof decodeSetlist>){
  const store=new RevisionStore(db,scope);
  const deleted=new Set<string>();
  for(const id of new Set(payload.entries.map(e=>e.scoreId))){
    const h=await store.resolve({kind:"score",id});
    if(h.status==="current"&&h.head.operation==="delete")deleted.add(id);
  }
  return {...payload,entries:payload.entries.filter(e=>!deleted.has(e.scoreId))};
}

/** Publish only the removal of tombstoned entries, keeping every other field.
 * Advance a local baseline only if it referred to the exact parent revision.
 * A local edited list can then publish its remaining edits without resurrection. */
export async function pruneCloudSetlists(tx:SQLiteDatabase,scope:CloudScope,device:string,newId:()=>string){
  const store=new RevisionStore(tx,scope);
  if(!await tx.getFirstAsync("SELECT 1 FROM cloud_revisions WHERE scope=? AND entity_kind='score' AND json_extract(payload,'$.operation')='delete' LIMIT 1",scopeKey(scope)))return 0;
  const ids=await tx.getAllAsync<{entity_id:string}>("SELECT DISTINCT entity_id FROM cloud_revisions WHERE scope=? AND entity_kind='setlist'",scopeKey(scope));
  let changes=0;
  for(const {entity_id:id} of ids){
    const entity={kind:"setlist" as const,id};
    const h=await store.resolve(entity);
    if(h.status!=="current"||h.head.operation!=="put")continue;
    const payload=decodeSetlist(h.head.value);
    const next=await withoutDeletedScores(tx,scope,payload);
    if(next.entries.length===payload.entries.length)continue;
    const revision:CloudRevision={schemaVersion:1,entity,revisionId:newId(),deviceId:device,parentRevisionIds:[h.head.revisionId],operation:"put",value:setlistWireValue(next)};
    await store.recordLocal(revision);
    await tx.runAsync("UPDATE cloud_extra_baselines SET revision_id=?,payload=? WHERE scope=? AND kind='setlist' AND cloud_id=? AND revision_id=?",
      revision.revisionId,JSON.stringify(next),scopeKey(scope),id,h.head.revisionId);
    changes++;
  }
  return changes;
}
