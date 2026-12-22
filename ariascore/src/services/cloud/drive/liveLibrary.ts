import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SQLiteDatabase } from "expo-sqlite";
import * as FS from "expo-file-system/legacy";
import { randomUUID } from "expo-crypto";
import { getDatabase, initDB } from "../../../../utils/database";
import { clearCachedCatalogue } from "../../../../utils/library/cache";
import { GoogleDriveClient, GoogleDriveProvider } from "./GoogleDriveProvider";
import { authorizeGoogleDrive, authorizeDriveDiscovery } from "./nativeAuth";
import { createDriveLedger, SQLiteDriveLedger } from "./driveLedger";
import { expoDriveMedia, expoRevisionFiles, fingerprintFile } from "./expoMedia";
import { recordScoreDeletion, pruneCloudSetlists, withoutDeletedScores, scoreSupplementKinds, removeScoreRow, markDownloadRemoved } from "../scoreDeletion";
import { applySetlistDeletions, clearLocalDeletion, isLocallyDeleted, missingCloudEntityIds } from "../localDeletion";
import { migrateCloudIdentities } from "../localIdentity";
import { createRevisionStore, RevisionStore } from "../revisionStore";
import { scopeKey, type CloudScope } from "../outbox";
import { SyncEngine } from "../syncEngine";
import { ScoreBlobService } from "../scoreBlob";
import { decodeScorePayload, sameScoreContent, scoreWireValue, type ScorePayload, type ScoreMetadata } from "../scorePayload";
import type { CloudRevision, CloudQuota } from "../types";
import { canonicalJson, revisionObjectName } from "../revisionCodec";
import { uniqueIdentityMatches, fingerprintKey, type LocalCandidate, type RemoteCandidate } from "../identityReconciliation";
import { automaticSyncEnabled,saveAutoStatus,discoveryEnabled,setDiscovery,type AutoStatus } from "../autoPreferences";
import { rememberQuota, rememberInboxResult, notifyInboxImports } from "../cloudActivity";
import { safeBulkMessage, BulkSkip, makeBulkTasks, runBulkTasks, type BulkOptions, type BulkPlan, type BulkProgress } from "../bulkUpload";
import { CLOUD_SCORE_TITLE_SQL } from "../scoreTitle";
import { rotateMissingDownloads, shouldContinueDownloads } from "../downloadQueue";
import { decodeExtra, emptyExtra, extraValue, sameExtra, type ExtraData, type ExtraKind, type PortableBookmark, type PortableLabel } from "../scoreExtras";
import { loadAnnotationDocument, replaceAnnotationDocumentIfUnchanged } from "../../annotations/annotationRepository";
import { decodeSetlist, readLocalSetlist, importNewSetlist, sameSetlist, setlistWireValue, type LocalSetlist, type SetlistPayload } from "../setlistPayload";

const BINDING = "ariascore.cloud.library.binding.v1";
const DEVICE = "ariascore.cloud.device.v1";
export interface CloudBinding { accountId: string; account: string; rootId: string; enabled: boolean }
export interface LocalCloudScore { id: number; cloudId: string; title: string }
export interface ExtraStatus { kind: ExtraKind; status: "available" | "conflict" | "unavailable"; revisionId: string }
export interface CloudCatalogueItem { id: string; title: string; revisionId: string; status: "cloud-only" | "on-device" | "update-available" | "conflict" | "unavailable"; versions?: string[]; choices?: {revisionId:string;label:string}[]; headIds?:string[]; extras?: ExtraStatus[]; payload?:ScorePayload; needsIdentityReview?:boolean; labels?:string[]; setlists?:string[] }
export interface CloudSetlist {id:string;name:string;revisionId:string;status:"cloud-only"|"on-device"|"update-available"|"conflict";entryCount:number;payload?:SetlistPayload}
export interface CloudView { binding: CloudBinding; quota: CloudQuota; local: LocalCloudScore[]; remote: CloudCatalogueItem[]; localSetlists:LocalSetlist[]; remoteSetlists:CloudSetlist[]; localFolders?:{id:number;cloudId:string}[] }
type Row = LocalCloudScore & { uri: string; originalFilename: string; favourite: number; metadataId: number | null } & ScoreMetadata;
type Baseline = { revision_id: string; payload: string };
const localQuery = `SELECT m.id, m.cloud_id AS cloudId, ${CLOUD_SCORE_TITLE_SQL} AS title, m.uri, m.original_filename AS originalFilename,
  m.is_favourite AS favourite, mm.id AS metadataId, mm.document_type AS documentType,
  mm.composer, mm.arranger, mm.editor, mm.publisher, mm.genre, mm.key_signature AS keySignature,
  mm.time_signature AS timeSignature, mm.page_count AS pageCount FROM music m LEFT JOIN music_metadata mm ON m.id=mm.id`;

export async function getCloudBinding(): Promise<CloudBinding | null> {
  const raw = await AsyncStorage.getItem(BINDING);
  if (!raw) return null;
  const b = JSON.parse(raw) as CloudBinding;
  if (!b.accountId || !b.rootId || typeof b.enabled !== "boolean") throw new Error("Invalid saved cloud association");
  return b;
}

let running = false;
export type CloudOperation = "idle" | "automatic" | "manual";
let cloudOperation:CloudOperation="idle";
const operationListeners=new Set<(operation:CloudOperation)=>void>();
export function getCloudOperation():CloudOperation{return cloudOperation;}
export function subscribeCloudOperation(listener:(operation:CloudOperation)=>void){
  operationListeners.add(listener);
  listener(cloudOperation);
  return ()=>{operationListeners.delete(listener);};
}
function setCloudOperation(operation:CloudOperation){
  cloudOperation=operation;
  for(const listener of operationListeners)try{listener(operation);}catch{}
}
// The initial connection can take several network/DB phases. Expose progress
// independently of the operation lock; listeners receive the current phase.
let cloudRefreshStage: string|null = null;
const refreshStageListeners = new Set<(stage:string|null)=>void>();
export function getCloudRefreshStage(){return cloudRefreshStage;}
export function subscribeCloudRefreshStage(listener:(stage:string|null)=>void){
  refreshStageListeners.add(listener);listener(cloudRefreshStage);
  return ()=>{refreshStageListeners.delete(listener);};
}
function setCloudRefreshStage(stage:string|null){
  cloudRefreshStage=stage;
  for(const listener of refreshStageListeners)try{listener(stage);}catch{}
}
let autoPaused=false;
const automaticRequests=new Set<()=>void>();
export function subscribeAutomaticSyncRequest(listener:()=>void){automaticRequests.add(listener);return ()=>{automaticRequests.delete(listener);};}
export function requestAutomaticSync(){for(const listener of automaticRequests)try{listener();}catch{}}
let cachedAuthorization:{token:string;accountId:string;expires:number}|undefined;
const autoListeners=new Set<()=>void>();
export function subscribeCloudChanges(listener:()=>void){autoListeners.add(listener);return ()=>{autoListeners.delete(listener);};}
function notifyCloudChanges(){for(const listener of autoListeners)try{listener();}catch{}}
export function resumeAutomaticSync(){autoPaused=false;}

async function exclusive<T>(task: () => Promise<T>,operation:"automatic"|"manual"="manual"): Promise<T> {
  if (running) throw new Error("Cloud operation already running");
  running = true;
  setCloudOperation(operation);
  try { return await task(); } finally { running = false;setCloudRefreshStage(null);setCloudOperation("idle"); }
}
export async function disconnectCloud(): Promise<void> {
  await exclusive(async () => {
    const b = await getCloudBinding();
    if (b) await AsyncStorage.setItem(BINDING, JSON.stringify({ ...b, enabled: false }));
    cachedAuthorization=undefined;discoveryAuthorization=undefined;autoPaused=false;
    notifyCloudChanges();
  });
}
async function openSession(connect = false, automatic=false, report?: (stage:string)=>void) {
  report?.("Authorizing Google Drive…");
  const prior = await getCloudBinding();
  if (!connect && !prior?.enabled) throw new Error("Connect your cloud library first");
  const token = automatic&&cachedAuthorization&&cachedAuthorization.accountId===prior?.accountId&&cachedAuthorization.expires>Date.now()?cachedAuthorization.token:await authorizeGoogleDrive();
  report?.("Identifying your Google Drive account…");
  const client = new GoogleDriveClient({ accessToken: async () => token });
  const about = await client.json<{ user?: { permissionId?: string; emailAddress?: string } }>("/about", { fields: "user(permissionId,emailAddress)" });
  const accountId = about.user?.permissionId;
  if (!accountId) throw new Error("Could not identify the Google account");
  if (prior && prior.accountId !== accountId) {cachedAuthorization=undefined;throw new Error("Different Google account selected. Reconnect the original account; switching libraries is not yet supported.");}
  report?.("Opening your cloud library…");
  let roots = await client.findLibraryRoots();
  if (!roots.length && !prior && connect) {
    await client.createLibraryRoot();
    roots = await client.findLibraryRoots();
  }
  if (roots.length !== 1 || (prior && prior.rootId !== roots[0]?.id)) throw new Error("Cloud library missing or multiple libraries found. No data changed.");
  if(!automatic||cachedAuthorization?.token!==token)cachedAuthorization={token,accountId,expires:Date.now()+40*60*1000};
  if(!automatic)autoPaused=false;
  const binding: CloudBinding = { accountId, account: about.user?.emailAddress ?? prior?.account ?? "Google Drive", rootId: roots[0].id, enabled: true };
  const scope: CloudScope = { provider: "google-drive", accountId, libraryId: binding.rootId };
  report?.("Preparing local sync data…");
  await initDB();
  const db = await getDatabase();
  await migrateCloudIdentities(db);
  await createRevisionStore(db);
  await createDriveLedger(db);
  await db.execAsync(`CREATE TABLE IF NOT EXISTS cloud_score_baselines (
    scope TEXT NOT NULL, cloud_id TEXT NOT NULL, revision_id TEXT NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY(scope, cloud_id)
  );`);
  await db.execAsync(`CREATE TABLE IF NOT EXISTS cloud_extra_baselines (
    scope TEXT NOT NULL, kind TEXT NOT NULL, cloud_id TEXT NOT NULL, revision_id TEXT NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY(scope,kind,cloud_id)
  );`);
  if (connect) {
    await AsyncStorage.setItem(BINDING, JSON.stringify(binding));
    // Reveal the connected controls immediately, not after initial refresh.
    notifyCloudChanges();
  }
  let device = await AsyncStorage.getItem(DEVICE);
  if (!device) { device = randomUUID(); await AsyncStorage.setItem(DEVICE, device); }
  const provider = new GoogleDriveProvider(client, binding.rootId, expoDriveMedia, new SQLiteDriveLedger(db, scope));
  const engine = new SyncEngine(db, scope, provider, expoRevisionFiles);
  const blobs = new ScoreBlobService(provider, { fingerprint: fingerprintFile, allocate: expoRevisionFiles.allocate, remove: expoRevisionFiles.remove });
  return { binding, scope, db, provider, engine, blobs, device, client };
}
type Session = Awaited<ReturnType<typeof openSession>>;
async function drain(s: Session) {
  for (let i = 0; i < 10; i++) {
    const result = await s.engine.sync();
    if (!result.morePull && !result.morePush) return;
  }
  throw new Error("More cloud work remains. Refresh to continue.");
}
async function baseline(db: SQLiteDatabase, scope: CloudScope, id: string) {
  return db.getFirstAsync<Baseline>("SELECT revision_id,payload FROM cloud_score_baselines WHERE scope=? AND cloud_id=?", scopeKey(scope), id);
}
async function saveBaseline(db: SQLiteDatabase, scope: CloudScope, rev: CloudRevision, payload: ScorePayload) {
  await db.runAsync(`INSERT INTO cloud_score_baselines(scope,cloud_id,revision_id,payload) VALUES (?,?,?,?)
    ON CONFLICT(scope,cloud_id) DO UPDATE SET revision_id=excluded.revision_id,payload=excluded.payload`,
    scopeKey(scope), rev.entity.id, rev.revisionId, JSON.stringify(payload));
}
async function rowPayload(row: Row, blob: ScorePayload["blob"]): Promise<ScorePayload> {
  return decodeScorePayload({ title: row.title, originalFilename: row.originalFilename ?? "score.pdf",
    favourite: row.favourite === 1, blob, metadata: row.metadataId === null ? null : {
      documentType: row.documentType, composer: row.composer, arranger: row.arranger, editor: row.editor,
      publisher: row.publisher, genre: row.genre, keySignature: row.keySignature, timeSignature: row.timeSignature, pageCount: row.pageCount,
    } });
}

/** Adopt only a unique byte-identical and metadata-identical remote identity.
 * An unpublished local row keeps its integer ID, file URI and dependent rows.
 * Same-title, byte-identical matches with differing metadata are linked without
 * a baseline and require an explicit choice. No network calls here. */
const reconciliationScans=new Map<string,string>();
async function reconcileExistingScores(db:SQLiteDatabase,scope:CloudScope,force=false):Promise<number>{
  const store=new RevisionStore(db,scope);
  const rows=await db.getAllAsync<Row>(localQuery);
  const occupied=new Set(rows.map(r=>r.cloudId));
  const known=await db.getAllAsync<{entity_id:string}>("SELECT DISTINCT entity_id FROM cloud_revisions WHERE scope=? AND entity_kind='score'",scopeKey(scope));
  const knownIds=new Set(known.map(r=>r.entity_id));
  const marker=JSON.stringify([rows.map(r=>[r.id,r.cloudId,r.title,r.uri,r.favourite]),known.map(r=>r.entity_id).sort()]);
  if(!force&&reconciliationScans.get(scopeKey(scope))===marker)return 0;
  const remote:RemoteCandidate[]=[];
  const revisions=new Map<string,CloudRevision>();
  for(const {entity_id:id} of known){
    if(occupied.has(id)||await isLocallyDeleted(db,"score",id))continue;
    try{const h=await store.resolve({kind:"score",id});if(h.status==="current"&&h.head.operation==="put"){remote.push({id,payload:decodeScorePayload(h.head.value)});revisions.set(id,h.head);}}catch{}
  }
  if(!remote.length){reconciliationScans.set(scopeKey(scope),marker);return 0;}
  const remoteHashes=new Set(remote.map(r=>fingerprintKey(r.payload.blob)));
  const candidates:LocalCandidate[]=[];
  const byId=new Map(rows.map(r=>[r.id,r]));
  for(const row of rows){
    // Exclude identities with any previously published revision or baseline.
    if(knownIds.has(row.cloudId)||await baseline(db,scope,row.cloudId))continue;
    try{
      const fp=await fingerprintFile(row.uri);
      const blob={...fp,objectId:"local-fingerprint"};
      if(!remoteHashes.has(fingerprintKey(blob)))continue;
      candidates.push({id:row.id,cloudId:row.cloudId,payload:await rowPayload(row,blob)});
    }catch{}
  }
  let linked=0;
  for(const match of uniqueIdentityMatches(candidates,remote)){
    const row=byId.get(match.local.id)!;
    const rev=revisions.get(match.remote.id)!;
    // Check bytes again immediately before acquiring the write transaction.
    const fp=await fingerprintFile(row.uri).catch(()=>null);
    if(!fp||fingerprintKey({...fp,objectId:"local"})!==fingerprintKey(match.remote.payload.blob))continue;
    await db.withExclusiveTransactionAsync(async tx=>{
      const now=await tx.getFirstAsync<Row>(localQuery+" WHERE m.id=?",row.id);
      if(!now||now.cloudId!==row.cloudId||now.uri!==row.uri||!sameScoreContent(await rowPayload(now,match.remote.payload.blob),match.local.payload))return;
      const currentStore=new RevisionStore(tx,scope);
      if((await currentStore.resolve({kind:"score",id:row.cloudId})).status!=="empty"||await baseline(tx,scope,row.cloudId))return;
      const target=await currentStore.resolve({kind:"score",id:match.remote.id});
      if(target.status!=="current"||target.head.revisionId!==rev.revisionId||await isLocallyDeleted(tx,"score",match.remote.id)||await tx.getFirstAsync("SELECT id FROM music WHERE cloud_id=?",match.remote.id))return;
      await tx.runAsync("UPDATE music SET cloud_id=? WHERE id=? AND cloud_id=?",match.remote.id,row.id,row.cloudId);
      // A missing baseline explicitly marks metadata review. Neither side is
      // authoritative until the user chooses; preserve both payloads.
      if(match.identical)await saveBaseline(tx,scope,rev,match.remote.payload);
      linked++;
    });
  }
  if(linked)clearCachedCatalogue();
  reconciliationScans.set(scopeKey(scope),marker);
  return linked;
}
async function guardDuplicateScore(s:Session,cloudId:string,fingerprint:{sha256:string;bytes:number}){
  const ids=await s.db.getAllAsync<{entity_id:string}>("SELECT DISTINCT entity_id FROM cloud_revisions WHERE scope=? AND entity_kind='score' AND entity_id<>?",scopeKey(s.scope),cloudId);
  const store=new RevisionStore(s.db,s.scope);
  for(const {entity_id:id} of ids){
    const h=await store.resolve({kind:"score",id});
    const heads=h.status==="current"?[h.head]:h.status==="conflict"?h.heads:[];
    if(heads.some(r=>r.operation==="put"&&fingerprintKey(decodeScorePayload(r.value).blob)===fingerprintKey({...fingerprint,objectId:"local"})))
      throw new BulkSkip("Identical PDF already exists under another cloud identity. Refresh and reconcile this score before publishing.");
  }
}

async function view(s: Pick<Session,"binding"|"scope"|"db"> & {provider?:Session["provider"]}): Promise<CloudView> {
  const local = await s.db.getAllAsync<LocalCloudScore>(`SELECT m.id,m.cloud_id AS cloudId,${CLOUD_SCORE_TITLE_SQL} AS title FROM music m LEFT JOIN music_metadata mm ON m.id=mm.id ORDER BY title COLLATE NOCASE`);
  const downloaded = await s.db.getAllAsync<{cloud_id:string}>("SELECT cloud_id FROM music WHERE uri<>''");
  const localIds = new Set(downloaded.map(row => row.cloud_id));
  const allLocalIds=new Set(local.map(row=>row.cloudId));
  const ids = await s.db.getAllAsync<{ entity_id: string }>("SELECT DISTINCT entity_id FROM cloud_revisions WHERE scope=? AND entity_kind='score'", scopeKey(s.scope));
  const store = new RevisionStore(s.db, s.scope);
  const remote: CloudCatalogueItem[] = [];
  for (const { entity_id: id } of ids) {
    try {
      const resolved = await store.resolve({ kind: "score", id });
      if (resolved.status === "conflict") {
        const versions = resolved.heads.map(h => h.operation === "delete" ? "Deleted version" : decodeScorePayload(h.value).title);
        const choices = resolved.heads.flatMap(h => h.operation === "put" ? [{ revisionId:h.revisionId,
          label:decodeScorePayload(h.value).title+" · "+h.revisionId.slice(0,8) }] : []);
        remote.push({ id, title: versions.join(" / "), revisionId: "", status: "conflict", versions, choices, headIds:resolved.heads.map(h=>h.revisionId) });
      } else if(resolved.status==="current"&&resolved.head.operation==="delete"&&allLocalIds.has(id)){
        remote.push({id,title:"Deleted on another device — local copy needs review",revisionId:resolved.head.revisionId,status:"conflict"});
      } else if (resolved.status === "current" && resolved.head.operation === "put") {
        const payload = decodeScorePayload(resolved.head.value);
        const base = await baseline(s.db, s.scope, id);
        const status = !localIds.has(id) ? "cloud-only" : base?.revision_id === resolved.head.revisionId ? "on-device" : "update-available";
        const extras: ExtraStatus[] = [];
        let labels:string[]=[];
        for (const kind of ["annotation-document","score-bookmarks","score-labels"] as const) {
          try {
            const extra = await store.resolve({ kind, id });
            if (extra.status === "conflict") extras.push({kind,status:"conflict",revisionId:""});
            else if (extra.status === "current" && extra.head.operation === "put") {
              const decoded=decodeExtra(kind,extra.head.value);
              if(decoded.kind==="score-labels"&&decoded.pdfHash===payload.blob.sha256)labels=decoded.labels.map(l=>l.name);
              extras.push({kind,status:"available",revisionId:extra.head.revisionId});
            }
          } catch { extras.push({kind,status:"unavailable",revisionId:""}); }
        }
        remote.push({ id, title: payload.title, revisionId: resolved.head.revisionId, status, extras, payload, labels, needsIdentityReview:localIds.has(id)&&!base });
      }
    } catch { remote.push({ id, title: "Unresolved cloud score", revisionId: "", status: "unavailable" }); }
  }
  const localSetlists=await s.db.getAllAsync<LocalSetlist>("SELECT id,cloud_id AS cloudId,name FROM setlists ORDER BY name COLLATE NOCASE");
  const localSetlistIds=new Set(localSetlists.map(x=>x.cloudId));
  const remoteSetlists:CloudSetlist[]=[];
  const setlistIds=await s.db.getAllAsync<{entity_id:string}>("SELECT DISTINCT entity_id FROM cloud_revisions WHERE scope=? AND entity_kind='setlist'",scopeKey(s.scope));
  for(const {entity_id:id} of setlistIds){
    try{
      const h=await store.resolve({kind:"setlist",id});
      if(h.status==="conflict"){remoteSetlists.push({id,name:"Competing setlist versions",revisionId:"",status:"conflict",entryCount:0});continue;}
      if(h.status==="current"&&h.head.operation==="delete"&&localSetlistIds.has(id)){
        remoteSetlists.push({id,name:"Setlist deleted on another device — local changes retained",revisionId:"",status:"conflict",entryCount:0});continue;
      }
      if(h.status!=="current"||h.head.operation!=="put"||await isLocallyDeleted(s.db,"setlist",id))continue;
      const payload=await withoutDeletedScores(s.db,s.scope,decodeSetlist(h.head.value));
      for(const score of remote)if(payload.entries.some(e=>e.scoreId===score.id))score.setlists=[...(score.setlists??[]),payload.name];
      const base=await extraBaseline(s.db,s.scope,"setlist",id);
      remoteSetlists.push({id,name:payload.name,revisionId:h.head.revisionId,entryCount:payload.entries.length,payload,
        status:!localSetlistIds.has(id)?"cloud-only":base?.revision_id===h.head.revisionId?"on-device":"update-available"});
    }catch{remoteSetlists.push({id,name:"Unresolved setlist",revisionId:"",status:"conflict",entryCount:0});}
  }
  const localFolders=await s.db.getAllAsync<{id:number;cloudId:string}>("SELECT id,cloud_id AS cloudId FROM setlist_folders");
  const quota=s.provider?await s.provider.getQuota():{};
  if(s.provider)await rememberQuota(s.binding,quota).catch(()=>{});
  return { localFolders, binding: s.binding, quota, local, remote: remote.sort((a,b) => a.title.localeCompare(b.title)),localSetlists,remoteSetlists:remoteSetlists.sort((a,b)=>a.name.localeCompare(b.name)) };
}
/** Read the durable scoped journal without contacting Google or mutating rows.
 * Library navigation must remain usable offline and never prompt for consent. */
export async function readCachedCloudView():Promise<CloudView|null>{
  const binding=await getCloudBinding();
  if(!binding?.enabled)return null;
  await initDB();
  const db=await getDatabase();
  const scope:CloudScope={provider:"google-drive",accountId:binding.accountId,libraryId:binding.rootId};
  // Identity reconciliation is done by explicit/automatic sync, not readers.
  // Starting an exclusive operation here can cause refresh/idle feedback loops.
  return view({binding,db,scope});
}
let discoveryAuthorization:{token:string;accountId:string;expires:number}|undefined;
async function discoveryClient(binding:CloudBinding,interactive:boolean){
  let cached=discoveryAuthorization;
  if(!cached||cached.accountId!==binding.accountId||cached.expires<=Date.now()){
    const token=await authorizeDriveDiscovery(interactive);
    const client=new GoogleDriveClient({accessToken:async()=>token});
    const about=await client.json<{user?:{permissionId?:string}}>("/about",{fields:"user(permissionId)"});
    if(about.user?.permissionId!==binding.accountId)throw Error("Select the connected Google account for PDF discovery.");
    cached={token,accountId:binding.accountId,expires:Date.now()+40*60*1000};
    discoveryAuthorization=cached;
  }
  const token=cached.token;
  return new GoogleDriveClient({accessToken:async()=>token});
}
export async function configurePdfDiscovery(enabled:boolean):Promise<CloudView>{
  return exclusive(async()=>{
    const s=await openSession();
    if(enabled)await discoveryClient(s.binding,true);
    else discoveryAuthorization=undefined;
    await setDiscovery(s.binding,enabled);
    await drain(s);
    if(enabled)await discoverPdfs(s,true);
    return view(s);
  });
}
/** Only current, non-deleted score heads authorize cleanup. Historical or
 * conflicted copies prevent duplicate registration but never justify trashing. */
async function discoverPdfs(s:Session,interactive:boolean,canContinue=()=>true):Promise<number>{
  if(!await discoveryEnabled(s.binding))return 0;
  const inboxId=await s.client.ensureImportInbox(s.binding.rootId);
  const client=await discoveryClient(s.binding,interactive);
  const store=new RevisionStore(s.db,s.scope);
  const known=await s.db.getAllAsync<{entity_id:string}>("SELECT DISTINCT entity_id FROM cloud_revisions WHERE scope=? AND entity_kind='score'",scopeKey(s.scope));
  const hashes=new Set<string>();
  const current=new Map<string,CloudRevision[]>();
  const register=(rev:CloudRevision)=>{
    if(rev.operation!=="put")return;
    const hash=decodeScorePayload(rev.value).blob.sha256;
    const candidates=current.get(hash)??[];
    candidates.push(rev);current.set(hash,candidates);
  };
  for(const {entity_id:id} of known){
    const revisions=await store.revisions({kind:"score",id});
    for(const r of revisions)if(r.operation==="put")hashes.add(decodeScorePayload(r.value).blob.sha256);
    const h=await store.resolve({kind:"score",id});
    if(h.status==="current")register(h.head);
  }
  const clean=async(file:{id:string;sha256:string;bytes:number})=>{
    for(const candidate of current.get(file.sha256)??[]){
      // Re-read current head after drain; never rely on a stale or deleted head.
      const h=await store.resolve(candidate.entity);
      if(h.status!=="current"||h.head.operation!=="put"||h.head.revisionId!==candidate.revisionId)continue;
      const revision=h.head;
      const blob=decodeScorePayload(revision.value).blob;
      if(blob.sha256!==file.sha256||blob.bytes!==file.bytes)continue;
      const temp=await expoRevisionFiles.allocate();
      try{
        await expoRevisionFiles.writeText(temp,canonicalJson(revision));
        await s.provider.verifyPublishedScore(blob,revisionObjectName(revision.revisionId),await fingerprintFile(temp));
      }finally{await expoRevisionFiles.remove(temp);}
      if(!canContinue()||!await discoveryEnabled(s.binding))return false;
      await client.trashImportedPdf(s.binding.rootId,inboxId,file);
      return true;
    }
    return false;
  };
  let imported=0,attempted=0,failed=0,processed=0;
  for(const file of await client.listImportPdfs(inboxId)){
    if(!canContinue()||!await discoveryEnabled(s.binding))break;
    if(!interactive&&attempted>=12)break;
    attempted++;
    let temp:string|undefined;
    let success=false;
    try{
      if(hashes.has(file.sha256)){
        // Previously processed originals are retried without re-uploading.
        success=await clean(file);if(!success)failed++;
        continue;
      }
      const entity={kind:"score" as const,id:"import-"+file.sha256};
      if((await store.resolve(entity)).status!=="empty"){failed++;continue;}
      temp=await expoRevisionFiles.allocate();
      await client.downloadImportPdf(inboxId,file,temp,expoDriveMedia);
      const blob=await s.blobs.publish(temp);
      const payload=decodeScorePayload({title:file.name.replace(/\.pdf$/i,"").trim()||"Untitled score",originalFilename:file.name,favourite:false,metadata:null,blob});
      await drain(s);
      const existing=await store.resolve(entity);
      if(existing.status!=="empty"){
        if(existing.status==="current")register(existing.head);
        success=await clean(file);if(!success)failed++;
        continue;
      }
      const revision:CloudRevision={schemaVersion:1,entity,revisionId:randomUUID(),deviceId:s.device,parentRevisionIds:[],operation:"put",value:scoreWireValue(payload)};
      await s.db.withExclusiveTransactionAsync(async tx=>{
        await new RevisionStore(tx,s.scope).recordLocal(revision);
      });
      hashes.add(file.sha256);imported++;
      await drain(s);
      const head=await store.resolve(entity);
      if(head.status==="current")register(head.head);
      success=await clean(file);if(!success)failed++;
    }catch{failed++;}finally{
      if(success)processed++;
      await rememberInboxResult(s.binding,{at:Date.now(),fileName:file.name,status:success?"processed":"failed",detail:success?undefined:"Import or cleanup needs review; retry sync."}).catch(()=>{});
      if(temp)await expoRevisionFiles.remove(temp);
    }
  }
  if(imported){clearCachedCatalogue();notifyCloudChanges();}
  notifyInboxImports(processed);
  if(failed)throw Error(`${failed} Inbox PDF(s) need review or cleanup retry; unverified originals were retained.`);
  return imported;
}
export async function refreshCloud(connect = false): Promise<CloudView> {
  return exclusive(async () => {
    const s = await openSession(connect, false, setCloudRefreshStage);
    setCloudRefreshStage("Checking cloud revisions…");
    await drain(s);
    setCloudRefreshStage("Reconciling library changes…");
    await applyScoreDeletions(s);
    await applySetlistDeletions(s.db,s.scope);
    await drain(s);
    setCloudRefreshStage("Checking the PDF Inbox…");
    await discoverPdfs(s,true);
    setCloudRefreshStage("Matching scores in your library…");
    await reconcileExistingScores(s.db,s.scope,true);
    setCloudRefreshStage("Loading your cloud catalogue…");
    const result = await view(s);
    notifyCloudChanges();
    return result;
  });
}

/** Explicit publish only. A competing remote edit is never overwritten. */
export async function publishLocalScore(id: number, expectedCloudId: string): Promise<CloudView> {
  return exclusive(async () => { const s=await openSession(); await drain(s); await publishScoreInSession(s,id,expectedCloudId); await drain(s); return view(s); });
}
async function publishScoreInSession(s:Session,id:number,expectedCloudId:string):Promise<boolean>{
    const row = await s.db.getFirstAsync<Row>(localQuery + " WHERE m.id=?", id);
    if (!row || !row.uri || row.cloudId !== expectedCloudId) throw new Error("Local score changed; refresh first.");
    const store = new RevisionStore(s.db, s.scope);
    const entity = { kind: "score" as const, id: row.cloudId };
    const head = await store.resolve(entity);
    const base = await baseline(s.db, s.scope, row.cloudId);
    if (head.status === "conflict" || (head.status === "current" && (head.head.operation==="delete"||head.head.revisionId !== base?.revision_id))) {
      throw new Error("Cloud score has changed. Resolve or download the cloud version before publishing.");
    }
    const fingerprint = await fingerprintFile(row.uri);
    if(head.status==="empty")await guardDuplicateScore(s,row.cloudId,fingerprint);
    const prior = base ? decodeScorePayload(JSON.parse(base.payload)) : null;
    const blob = prior && prior.blob.sha256 === fingerprint.sha256 && prior.blob.bytes === fingerprint.bytes
      ? prior.blob : await s.blobs.publish(row.uri);
    const payload = await rowPayload(row, blob);
    if (prior && sameScoreContent(prior, payload) && head.status === "current") return false;
    const revision: CloudRevision = { schemaVersion: 1, entity, revisionId: randomUUID(), deviceId: s.device,
      parentRevisionIds: head.status === "current" ? [head.head.revisionId] : [], operation: "put", value: scoreWireValue(payload) };
    await s.db.withExclusiveTransactionAsync(async tx => {
      const now = await tx.getFirstAsync<Row>(localQuery + " WHERE m.id=?", id);
      if (!now || now.cloudId !== row.cloudId || now.uri !== row.uri ||
          !sameScoreContent(await rowPayload(now, blob), payload)) throw new Error("Local score changed during upload; retry.");
      await new RevisionStore(tx, s.scope).recordLocal(revision);
      await saveBaseline(tx, s.scope, revision, payload);
    });
    return true;
}

async function writeMetadata(db: SQLiteDatabase, id: number, payload: ScorePayload) {
  const m = payload.metadata;
  if (!m) { await db.runAsync("DELETE FROM music_metadata WHERE id=?", id); return; }
  await db.runAsync(`INSERT INTO music_metadata(id,title,document_type,composer,arranger,editor,publisher,genre,key_signature,time_signature,page_count)
    VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,document_type=excluded.document_type,
    composer=excluded.composer,arranger=excluded.arranger,editor=excluded.editor,publisher=excluded.publisher,genre=excluded.genre,
    key_signature=excluded.key_signature,time_signature=excluded.time_signature,page_count=excluded.page_count`,
    id,payload.title,m.documentType,m.composer,m.arranger,m.editor,m.publisher,m.genre,m.keySignature,m.timeSignature,m.pageCount);
}

/** Import new scores or apply metadata-only updates to a verified unchanged local score.
 * Never replace existing PDF bytes, delete a score, or overwrite unsynced metadata. */
export async function downloadCloudScore(cloudId: string, expectedRevision: string): Promise<CloudView> {
  return exclusive(async () => { const s=await openSession(); await drain(s); await downloadScoreInSession(s,cloudId,expectedRevision,true); return view(s); });
}
async function downloadScoreInSession(s:Session,cloudId:string,expectedRevision:string, explicit=false):Promise<void>{
    if(!explicit&&await isLocallyDeleted(s.db,"score",cloudId))throw new BulkSkip("Score was removed from this device");
    const head = await new RevisionStore(s.db,s.scope).resolve({ kind: "score", id: cloudId });
    if (head.status !== "current" || head.head.operation !== "put" || head.head.revisionId !== expectedRevision) throw new Error("Cloud score changed. Refresh and review again.");
    const rev = head.head;
    const payload = decodeScorePayload(rev.value);
    const existing = await s.db.getFirstAsync<Row>(localQuery + " WHERE m.cloud_id=?", cloudId);
    if(existing&&!existing.uri){
      if(!explicit)throw new BulkSkip("Score was removed from this device");
      const base=await baseline(s.db,s.scope,cloudId);
      if(!base)throw Error("Removed score has no sync baseline; review first.");
      const prior=decodeScorePayload(JSON.parse(base.payload));
      if(prior.blob.sha256!==payload.blob.sha256||prior.blob.bytes!==payload.blob.bytes)
        throw Error("Cloud PDF changed; local annotations are preserved for review.");
      if(!FS.documentDirectory)throw Error("Managed storage unavailable");
      const dir=FS.documentDirectory+"scores/";
      await FS.makeDirectoryAsync(dir,{intermediates:true});
      const uri=dir+"cloud-"+randomUUID()+".pdf";
      const temp=await s.blobs.download(payload.blob);
      let committed=false;
      try{
        await FS.moveAsync({from:temp,to:uri});
        await s.db.withExclusiveTransactionAsync(async tx=>{
          const row=await tx.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",cloudId);
          if(!row||row.id!==existing.id||row.uri)throw Error("Local score changed; retry.");
          // Preserve local edits; the ordinary next sync reconciles metadata.
          await tx.runAsync("UPDATE music SET uri=? WHERE id=?",uri,row.id);
          await clearLocalDeletion(tx,"score",cloudId);
        });
        committed=true;
      }finally{
        await FS.deleteAsync(temp,{idempotent:true});
        if(!committed)await FS.deleteAsync(uri,{idempotent:true});
      }
    } else if (existing) {
      const base = await baseline(s.db,s.scope,cloudId);
      if (!base) throw new Error("Local score has no sync baseline. No changes applied.");
      const prior = decodeScorePayload(JSON.parse(base.payload));
      const actual = await fingerprintFile(existing.uri);
      if (actual.sha256 !== prior.blob.sha256 || actual.bytes !== prior.blob.bytes ||
          payload.blob.sha256 !== prior.blob.sha256 || payload.blob.bytes !== prior.blob.bytes ||
          !sameScoreContent(await rowPayload(existing,prior.blob),prior)) {
        throw new Error("Local changes or a different PDF require manual reconciliation. Existing score preserved.");
      }
      await s.db.withExclusiveTransactionAsync(async tx => {
        const current = await tx.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",cloudId);
        if (!current || current.uri !== existing.uri || !sameScoreContent(await rowPayload(current,prior.blob),prior)) throw new Error("Local score changed; retry.");
        await tx.runAsync("UPDATE music SET title=?,original_filename=?,is_favourite=?,updated_at=datetime('now') WHERE id=?",
          payload.title,payload.originalFilename,payload.favourite?1:0,current.id);
        await writeMetadata(tx,current.id,payload);
        await saveBaseline(tx,s.scope,rev,payload);
      });
    } else {
      if (!FS.documentDirectory) throw new Error("Managed storage unavailable");
      const dir = FS.documentDirectory+"scores/";
      await FS.makeDirectoryAsync(dir,{intermediates:true});
      const temp = await s.blobs.download(payload.blob);
      const uri = dir+"cloud-"+randomUUID()+".pdf";
      let committed = false;
      try {
        await FS.moveAsync({from:temp,to:uri});
        await s.db.withExclusiveTransactionAsync(async tx => {
          if(!explicit&&await isLocallyDeleted(tx,"score",cloudId))throw new BulkSkip("Score was removed from this device");
          // The new numeric score row has no local supplements; do not reuse old baselines.
          await tx.runAsync("DELETE FROM cloud_extra_baselines WHERE scope=? AND cloud_id=? AND kind IN ('annotation-document','score-bookmarks','score-labels')",scopeKey(s.scope),cloudId);
          const result = await tx.runAsync("INSERT INTO music(title,uri,original_filename,is_favourite,cloud_id) VALUES (?,?,?,?,?)",
            payload.title,uri,payload.originalFilename,payload.favourite?1:0,cloudId);
          await writeMetadata(tx,result.lastInsertRowId,payload);
          await saveBaseline(tx,s.scope,rev,payload);
          await clearLocalDeletion(tx,"score",cloudId);
        });
        committed = true;
      } finally {
        await FS.deleteAsync(temp,{idempotent:true});
        if (!committed) await FS.deleteAsync(uri,{idempotent:true});
      }
    }
    clearCachedCatalogue();
}

/** Remove only the downloaded bytes, retaining the score identity and all local supplements. */
async function cleanupManagedPdf(db:SQLiteDatabase,uri:string){
  const dir=FS.documentDirectory?FS.documentDirectory+"scores/":null;
  if(!dir||!uri.startsWith(dir)||!/^[-a-zA-Z0-9]+\.pdf$/i.test(uri.slice(dir.length)))return;
  try{
    if(!await db.getFirstAsync("SELECT 1 FROM music WHERE uri=? LIMIT 1",uri))await FS.deleteAsync(uri,{idempotent:true});
  }catch(error){console.warn("Managed PDF cleanup failed",error);}
}
async function cachedDeletionSession(){
  const binding=await getCloudBinding();
  if(!binding?.enabled)throw Error("Connect your cloud library first.");
  const device=await AsyncStorage.getItem(DEVICE);
  if(!device)throw Error("Refresh the cloud library first.");
  await initDB();const db=await getDatabase();
  return {binding,device,db,scope:{provider:"google-drive",accountId:binding.accountId,libraryId:binding.rootId}};
}
export async function removeScoreDownload(id:string,expectedRevision:string):Promise<CloudView>{
  return exclusive(async()=>{
    const s=await cachedDeletionSession();
    const row=await s.db.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
    const h=await new RevisionStore(s.db,s.scope).resolve({kind:"score",id});
    const base=await baseline(s.db,s.scope,id);
    if(!row?.uri||!base||h.status!=="current"||h.head.operation!=="put"||h.head.revisionId!==expectedRevision||base.revision_id!==expectedRevision)
      throw Error("Sync the score first; the downloaded version must match the cloud.");
    const dir=FS.documentDirectory?FS.documentDirectory+"scores/":null;
    if(!dir||!row.uri.startsWith(dir)||!/^[-a-zA-Z0-9]+\.pdf$/i.test(row.uri.slice(dir.length)))throw Error("Only app-managed PDFs can be removed.");
    const fp=await fingerprintFile(row.uri),p=decodeScorePayload(h.head.value);
    if(fp.sha256!==p.blob.sha256||fp.bytes!==p.blob.bytes)throw Error("PDF has local changes; sync first.");
    await s.db.withExclusiveTransactionAsync(async tx=>{
      const now=await tx.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
      const head=await new RevisionStore(tx,s.scope).resolve({kind:"score",id});
      if(!now||now.id!==row.id||now.uri!==row.uri||head.status!=="current"||head.head.revisionId!==expectedRevision)throw Error("Score changed; refresh.");
      await markDownloadRemoved(tx,id,row.id,row.uri);
    });
    clearCachedCatalogue();await cleanupManagedPdf(s.db,row.uri);notifyCloudChanges();return view(s);
  });
}
/** User-confirmed logical deletion, durable offline until next sync. */
export async function deleteCloudScoreEverywhere(id:string,expectedRevision:string):Promise<CloudView>{
  return exclusive(async()=>{
    const s=await cachedDeletionSession();
    let uri="";
    await s.db.withExclusiveTransactionAsync(async tx=>{
      const head=await new RevisionStore(tx,s.scope).resolve({kind:"score",id});
      if(!(head.status==="current"&&head.head.operation==="delete"&&head.head.revisionId===expectedRevision))
        await recordScoreDeletion(tx,s.scope,id,expectedRevision,s.device,randomUUID);
      const local=await tx.getFirstAsync<{id:number;uri:string}>("SELECT id,uri FROM music WHERE cloud_id=?",id);
      if(local){uri=local.uri;await removeScoreRow(tx,local.id);}
      await tx.runAsync("INSERT OR IGNORE INTO cloud_local_deletions(kind,cloud_id) VALUES ('score',?)",id);
      await pruneCloudSetlists(tx,s.scope,s.device,randomUUID);
    });
    clearCachedCatalogue();await cleanupManagedPdf(s.db,uri);notifyCloudChanges();
    try{await drain(await openSession(false,true));}catch(error){console.warn("Cloud deletion queued for next sync",error);}
    return view(s);
  });
}
/** Apply only unchanged copies. Concurrent metadata, PDF and supplement edits
 * keep the local copy visible for review rather than destroying it. */
async function applyScoreDeletions(s:Session){
  const rows=await s.db.getAllAsync<{cloud_id:string}>(`SELECT DISTINCT m.cloud_id FROM music m JOIN cloud_revisions r ON r.entity_id=m.cloud_id
    WHERE r.scope=? AND r.entity_kind='score' AND json_extract(r.payload,'$.operation')='delete'`,scopeKey(s.scope));
  let changed=0,needsReview=0;
  const store=new RevisionStore(s.db,s.scope);
  for(const {cloud_id:id} of rows){
    try{
      const h=await store.resolve({kind:"score",id});
      if(h.status!=="current"||h.head.operation!=="delete")continue;
      const base=await baseline(s.db,s.scope,id);
      if(!base||!h.head.parentRevisionIds.includes(base.revision_id))throw Error("Local score requires review");
      const row=await s.db.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
      if(!row)continue;
      const p=decodeScorePayload(JSON.parse(base.payload));
      if(row.uri){const fp=await fingerprintFile(row.uri);if(fp.sha256!==p.blob.sha256||fp.bytes!==p.blob.bytes)throw Error("Local PDF changed");}
      if(!sameScoreContent(p,await rowPayload(row,p.blob)))throw Error("Local metadata changed");
      await s.db.withExclusiveTransactionAsync(async tx=>{
        const current=await tx.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
        if(!current||current.id!==row.id||current.uri!==row.uri||!sameScoreContent(p,await rowPayload(current,p.blob)))throw Error("Local score changed");
        for(const kind of scoreSupplementKinds){
          const prior=await extraBaseline(tx,s.scope,kind,id),local=await readExtra(tx,kind,row.id,p.blob.sha256);
          const extra=await new RevisionStore(tx,s.scope).resolve({kind,id});
          if(extra.status==="conflict"||(extra.status==="current"&&extra.head.operation==="put"&&extra.head.revisionId!==prior?.revision_id)||(prior?!sameExtra(decodeExtra(kind,JSON.parse(prior.payload)),local):!emptyExtra(local)))throw Error("Local supplement changed");
        }
        await removeScoreRow(tx,row.id);
      });
      await cleanupManagedPdf(s.db,row.uri);clearCachedCatalogue();changed++;
    }catch{needsReview++;}
  }
  // Adopt a remote setlist revision that differs only by removed tombstoned
  // entries. This avoids falsely treating the cascade as an unrelated edit.
  const lists=await s.db.getAllAsync<{cloud_id:string}>("SELECT cloud_id FROM setlists");
  for(const {cloud_id:id} of lists){
    try{
      const h=await store.resolve({kind:"setlist",id}),base=await extraBaseline(s.db,s.scope,"setlist",id);
      if(h.status!=="current"||h.head.operation!=="put"||!base||h.head.revisionId===base.revision_id)continue;
      const before=decodeSetlist(JSON.parse(base.payload));
      const after=decodeSetlist(h.head.value);
      if(sameSetlist(await withoutDeletedScores(s.db,s.scope,before),after)){
        await saveSetlistBaseline(s.db,s.scope,h.head);
      }
    }catch{needsReview++;}
  }
  // Keep current setlist cloud heads free of deleted references, including
  // late writes from devices that had been offline.
  await s.db.withExclusiveTransactionAsync(async tx=>{changed+=await pruneCloudSetlists(tx,s.scope,s.device,randomUUID);});
  if(changed)clearCachedCatalogue();
  return {changed,needsReview};
}

async function extraBaseline(db:SQLiteDatabase,scope:CloudScope,kind:ExtraKind|"setlist",id:string) {
  return db.getFirstAsync<Baseline>("SELECT revision_id,payload FROM cloud_extra_baselines WHERE scope=? AND kind=? AND cloud_id=?",scopeKey(scope),kind,id);
}
async function saveExtraBaseline(db:SQLiteDatabase,scope:CloudScope,rev:CloudRevision,extra:ExtraData) {
  await db.runAsync(`INSERT INTO cloud_extra_baselines(scope,kind,cloud_id,revision_id,payload) VALUES (?,?,?,?,?)
    ON CONFLICT(scope,kind,cloud_id) DO UPDATE SET revision_id=excluded.revision_id,payload=excluded.payload`,
    scopeKey(scope),extra.kind,rev.entity.id,rev.revisionId,JSON.stringify(extraValue(extra)));
}
async function readExtra(db:SQLiteDatabase,kind:ExtraKind,localId:number,pdfHash:string):Promise<ExtraData> {
  if(kind==="annotation-document")return decodeExtra(kind,{pdfHash,document:await loadAnnotationDocument(localId)});
  if(kind==="score-labels"){
    const labels=await db.getAllAsync<PortableLabel>(`SELECT l.cloud_id AS id,l.name,l.colour
      FROM labels l JOIN music_labels ml ON ml.label_id=l.id WHERE ml.music_id=? ORDER BY l.cloud_id`,localId);
    return decodeExtra(kind,{pdfHash,labels});
  }
  const bookmarks=await db.getAllAsync<PortableBookmark>(
    "SELECT cloud_id AS id,page_number AS page,label,created_at AS createdAt FROM music_bookmarks WHERE music_id=? ORDER BY cloud_id",localId);
  return decodeExtra(kind,{pdfHash,bookmarks});
}
async function extraContext(s:Session,id:string) {
  const row=await s.db.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
  if(!row)throw new Error("Download the score before synchronizing its annotations or bookmarks.");
  const head=await new RevisionStore(s.db,s.scope).resolve({kind:"score",id});
  if(head.status!=="current"||head.head.operation!=="put")throw new Error("Resolve the score version first.");
  const payload=decodeScorePayload(head.head.value);
  const hash=await fingerprintFile(row.uri);
  if(hash.sha256!==payload.blob.sha256||hash.bytes!==payload.blob.bytes)throw new Error("The local and cloud PDF versions differ.");
  return {row,pdfHash:hash.sha256};
}
export async function publishScoreExtra(id:string,kind:ExtraKind):Promise<CloudView>{
  return exclusive(async()=>{const s=await openSession();await drain(s);await publishExtraInSession(s,id,kind);await drain(s);return view(s);});
}
async function publishExtraInSession(s:Session,id:string,kind:ExtraKind,skipEmpty=false):Promise<boolean>{
    const {row,pdfHash}=await extraContext(s,id);
    const extra=await readExtra(s.db,kind,row.id,pdfHash);
    const entity={kind,id};
    const head=await new RevisionStore(s.db,s.scope).resolve(entity);
    const base=await extraBaseline(s.db,s.scope,kind,id);
    if(head.status==="conflict"||(head.status==="current"&&head.head.revisionId!==base?.revision_id))
      throw new Error("Competing cloud supplement found. Retrieve or reconcile it first.");
    if(skipEmpty&&head.status==="empty"&&emptyExtra(extra))return false;
    if(base&&sameExtra(decodeExtra(kind,JSON.parse(base.payload)),extra)&&head.status==="current")return false;
    const rev:CloudRevision={schemaVersion:1,entity,revisionId:randomUUID(),deviceId:s.device,
      parentRevisionIds:head.status==="current"?[head.head.revisionId]:[],operation:"put",value:extraValue(extra)};
    await s.db.withExclusiveTransactionAsync(async tx=>{
      const check=await tx.getFirstAsync<{id:number}>("SELECT id FROM music WHERE cloud_id=?",id);
      if(check?.id!==row.id)throw new Error("Local score changed");
      await new RevisionStore(tx,s.scope).recordLocal(rev);
      await saveExtraBaseline(tx,s.scope,rev,extra);
    });
    return true;
}
export async function downloadScoreExtra(id:string,kind:ExtraKind,revisionId:string):Promise<CloudView>{
  return exclusive(async()=>{const s=await openSession();await drain(s);await downloadExtraInSession(s,id,kind,revisionId);return view(s);});
}
async function downloadExtraInSession(s:Session,id:string,kind:ExtraKind,revisionId:string):Promise<void>{
    const {row,pdfHash}=await extraContext(s,id);
    const head=await new RevisionStore(s.db,s.scope).resolve({kind,id});
    if(head.status!=="current"||head.head.operation!=="put"||head.head.revisionId!==revisionId)throw new Error("Cloud supplement changed; refresh first.");
    const rev=head.head;
    const incoming=decodeExtra(kind,rev.value);
    if(incoming.pdfHash!==pdfHash)throw new Error("Cloud supplement is for a different PDF.");
    const base=await extraBaseline(s.db,s.scope,kind,id);
    const current=await readExtra(s.db,kind,row.id,pdfHash);
    const unchanged=base&&sameExtra(decodeExtra(kind,JSON.parse(base.payload)),current);
    if(!sameExtra(current,incoming)&&!unchanged&&!(!base&&emptyExtra(current)))throw new Error("Local annotations, labels or bookmarks have unsynced changes. Both versions are preserved.");
    if(incoming.kind==="annotation-document"&&current.kind==="annotation-document"){
      // Annotation storage has a separate DB. CAS serializes with editor writes.
      // If interrupted after applying, the identical-value check makes retry safe.
      const identity=await s.db.getFirstAsync<{id:number}>("SELECT id FROM music WHERE cloud_id=?",id);
      if(identity?.id!==row.id)throw new Error("Local score changed");
      if(!sameExtra(current,incoming))await replaceAnnotationDocumentIfUnchanged(row.id,current.document,incoming.document);
      await saveExtraBaseline(s.db,s.scope,rev,incoming);
    }else if(incoming.kind==="score-bookmarks"){
      await s.db.withExclusiveTransactionAsync(async tx=>{
        const identity=await tx.getFirstAsync<{id:number}>("SELECT id FROM music WHERE cloud_id=?",id);
        if(identity?.id!==row.id||!sameExtra(await readExtra(tx,kind,row.id,pdfHash),current))throw new Error("Local bookmarks changed");
        if(!sameExtra(current,incoming)){
          await tx.runAsync("DELETE FROM music_bookmarks WHERE music_id=?",row.id);
          for(const b of incoming.bookmarks)await tx.runAsync("INSERT INTO music_bookmarks(music_id,page_number,label,created_at,cloud_id) VALUES (?,?,?,?,?)",row.id,b.page,b.label,b.createdAt,b.id);
        }
        await saveExtraBaseline(tx,s.scope,rev,incoming);
      });
    }else if(incoming.kind==="score-labels"){
      await s.db.withExclusiveTransactionAsync(async tx=>{
        const identity=await tx.getFirstAsync<{id:number}>("SELECT id FROM music WHERE cloud_id=?",id);
        if(identity?.id!==row.id||!sameExtra(await readExtra(tx,kind,row.id,pdfHash),current))throw Error("Local labels changed");
        if(!sameExtra(current,incoming)){
          const labelIds:number[]=[];
          for(const label of incoming.labels){
            const existing=await tx.getFirstAsync<{id:number;name:string;colour:string|null}>("SELECT id,name,colour FROM labels WHERE cloud_id=?",label.id);
            if(existing){
              if(existing.name!==label.name||existing.colour!==label.colour)throw Error("A shared label has competing local changes");
              labelIds.push(existing.id);
            }else{
              const sameName=await tx.getFirstAsync<{id:number}>("SELECT id FROM labels WHERE name=? COLLATE NOCASE",label.name);
              if(sameName)throw Error("A local label already has this name with a different identity; reconcile before importing.");
              const created=await tx.runAsync("INSERT INTO labels(name,colour,cloud_id) VALUES (?,?,?)",label.name,label.colour,label.id);
              labelIds.push(created.lastInsertRowId);
            }
          }
          await tx.runAsync("DELETE FROM music_labels WHERE music_id=?",row.id);
          for(const labelId of labelIds)await tx.runAsync("INSERT INTO music_labels(music_id,label_id) VALUES (?,?)",row.id,labelId);
        }
        await saveExtraBaseline(tx,s.scope,rev,incoming);
      });
    }
    clearCachedCatalogue();
}

async function saveSetlistBaseline(db:SQLiteDatabase,scope:CloudScope,rev:CloudRevision){
  await db.runAsync(`INSERT INTO cloud_extra_baselines(scope,kind,cloud_id,revision_id,payload) VALUES (?,?,?,?,?)
    ON CONFLICT(scope,kind,cloud_id) DO UPDATE SET revision_id=excluded.revision_id,payload=excluded.payload`,
    scopeKey(scope),"setlist",rev.entity.id,rev.revisionId,JSON.stringify(rev.operation==="put"?rev.value:null));
}
export async function publishSetlist(localId:number,id:string):Promise<CloudView>{
  return exclusive(async()=>{const s=await openSession();await drain(s);await publishSetlistInSession(s,localId,id,true);await drain(s);return view(s);});
}
async function publishSetlistInSession(s:Session,localId:number,id:string,allowMissing:boolean):Promise<boolean>{
    const identity=await s.db.getFirstAsync<{id:number}>("SELECT id FROM setlists WHERE cloud_id=?",id);
    if(identity?.id!==localId)throw Error("Local setlist changed; refresh.");
    const initial=await readLocalSetlist(s.db,localId);
    const store=new RevisionStore(s.db,s.scope);
    const head=await store.resolve({kind:"setlist",id});
    const base=await extraBaseline(s.db,s.scope,"setlist",id);
    if(head.status==="conflict"||(head.status==="current"&&head.head.revisionId!==base?.revision_id))throw Error("Cloud setlist has competing changes.");
    // The explicit setlist publish also permits upload of its missing scores.
    // Already published scores are not modified or re-uploaded.
    for(const scoreId of new Set(initial.entries.map(e=>e.scoreId))){
      const h=await store.resolve({kind:"score",id:scoreId});
      if(h.status==="current"&&h.head.operation==="put")continue;
      if(h.status==="conflict"||h.status==="current")throw Error("Referenced score requires reconciliation.");
      if(!allowMissing)throw new BulkSkip("Referenced score was not published. Retry after resolving it.");
      const row=await s.db.getFirstAsync<{id:number}>("SELECT id FROM music WHERE cloud_id=?",scoreId);
      if(!row)throw Error("Referenced local score unavailable.");
      await publishScoreInSession(s,row.id,scoreId);
      await drain(s);
    }
    let changed=false;
    await s.db.withExclusiveTransactionAsync(async tx=>{
      const identity=await tx.getFirstAsync<{id:number}>("SELECT id FROM setlists WHERE cloud_id=?",id);
      if(identity?.id!==localId)throw Error("Local setlist changed; refresh.");
      const payload=await readLocalSetlist(tx,localId);
      if(!sameSetlist(initial,payload))throw Error("Setlist changed during transfer; retry. Previously uploaded scores are retained.");
      const store=new RevisionStore(tx,s.scope);
      for(const scoreId of new Set(payload.entries.map(e=>e.scoreId))){
        const score=await store.resolve({kind:"score",id:scoreId});
        if(score.status!=="current"||score.head.operation!=="put")throw Error("Publish every referenced score first.");
      }
      const entity={kind:"setlist" as const,id};
      const h=await store.resolve(entity);
      const base=await extraBaseline(tx,s.scope,"setlist",id);
      if(h.status==="conflict"||(h.status==="current"&&h.head.revisionId!==base?.revision_id))throw Error("Cloud setlist has competing changes; no overwrite performed.");
      if(h.status==="current"&&h.head.operation==="put"&&sameSetlist(decodeSetlist(h.head.value),payload))return;
      const rev:CloudRevision={schemaVersion:1,entity,revisionId:randomUUID(),deviceId:s.device,
        parentRevisionIds:h.status==="current"?[h.head.revisionId]:[],operation:"put",value:setlistWireValue(payload)};
      await store.recordLocal(rev);await saveSetlistBaseline(tx,s.scope,rev);changed=true;
    });
    return changed;
}
export async function downloadSetlist(id:string,revisionId:string):Promise<CloudView>{
  return exclusive(async()=>{
    const s=await openSession();await drain(s);
    const store=new RevisionStore(s.db,s.scope);
    const initial=await store.resolve({kind:"setlist",id});
    if(initial.status!=="current"||initial.head.operation!=="put"||initial.head.revisionId!==revisionId)throw Error("Cloud setlist changed; refresh.");
    const payload=await withoutDeletedScores(s.db,s.scope,decodeSetlist(initial.head.value));
    for(const scoreId of new Set(payload.entries.map(e=>e.scoreId))){
      const row=await s.db.getFirstAsync<{uri:string}>("SELECT uri FROM music WHERE cloud_id=?",scoreId);
      if(row?.uri){const info=await FS.getInfoAsync(row.uri);if(!info.exists||info.isDirectory)throw Error("A referenced local PDF is missing; reconcile the score first.");continue;}
      const h=await store.resolve({kind:"score",id:scoreId});
      if(h.status!=="current"||h.head.operation!=="put")throw Error("Referenced cloud score is unavailable or conflicted.");
      await downloadScoreInSession(s,scoreId,h.head.revisionId,true);
    }
    await s.db.withExclusiveTransactionAsync(async tx=>{
      const h=await new RevisionStore(tx,s.scope).resolve({kind:"setlist",id});
      if(h.status!=="current"||h.head.operation!=="put"||h.head.revisionId!==revisionId)throw Error("Cloud setlist changed; refresh.");
      const payload=await withoutDeletedScores(tx,s.scope,decodeSetlist(h.head.value));
      await importNewSetlist(tx,id,payload);
      await clearLocalDeletion(tx,"setlist",id);
      await saveSetlistBaseline(tx,s.scope,h.head);
    });
    clearCachedCatalogue();return view(s);
  });
}

/** Select a non-deleted score head explicitly; all competing revisions remain
 * in history. This does not overwrite any local score or delete remote bytes. */
export async function chooseScoreVersion(id:string,chosenRevision:string,expectedHeads:string[]):Promise<CloudView>{
  return exclusive(async()=>{
    const s=await openSession();await drain(s);
    await s.db.withExclusiveTransactionAsync(async tx=>{
      const store=new RevisionStore(tx,s.scope);
      const entity={kind:"score" as const,id};
      const current=await store.resolve(entity);
      if(current.status!=="conflict"||JSON.stringify(current.heads.map(h=>h.revisionId).sort())!==JSON.stringify([...expectedHeads].sort()))
        throw Error("Conflicting versions changed; refresh and review.");
      const chosen=current.heads.find(h=>h.revisionId===chosenRevision);
      if(!chosen||chosen.operation!=="put")throw Error("Select an existing score version.");
      const payload=decodeScorePayload(chosen.value);
      const revision:CloudRevision={schemaVersion:1,entity,revisionId:randomUUID(),deviceId:s.device,
        parentRevisionIds:current.heads.map(h=>h.revisionId),operation:"put",value:scoreWireValue(payload)};
      await store.recordLocal(revision);
    });
    await drain(s);return view(s);
  });
}

/** Plan from the local database and last known scoped baselines, without uploading.
 * PDF estimate is conservative: remote deduplication may reduce actual bytes.
 * New/changed items are rechecked in the foreground session before publication. */
export async function prepareBulkUpload(options:BulkOptions,selected?:readonly string[],cancel:()=>boolean=()=>false,onScan?:(done:number,total:number)=>void):Promise<BulkPlan>{
  const binding=await getCloudBinding();
  if(!binding?.enabled)throw Error("Connect Google Drive first.");
  await initDB();const db=await getDatabase();
  const scope:CloudScope={provider:"google-drive",accountId:binding.accountId,libraryId:binding.rootId};
  if(selected===undefined&&!running)await exclusive(()=>reconcileExistingScores(db,scope));
  const rows=await db.getAllAsync<Row>(localQuery+" WHERE m.uri<>'' ORDER BY title COLLATE NOCASE");
  const chosen=selected===undefined?rows:rows.filter(r=>selected.includes(r.cloudId));
  const scores=chosen.map(({id,cloudId,title})=>({id,cloudId,title}));
  const setlists=options.setlists&&selected===undefined?await db.getAllAsync<LocalSetlist>("SELECT id,cloud_id AS cloudId,name FROM setlists ORDER BY name COLLATE NOCASE"):[];
  let estimatedPdfBytes=0,pdfCandidates=0,unreadable=0;
  const unique=new Set<string>();
  for(let i=0;i<chosen.length;i++){
    if(cancel())throw Error("Estimate cancelled.");
    const row=chosen[i];
    try{
      const fingerprint=await fingerprintFile(row.uri);
      const base=await baseline(db,scope,row.cloudId);
      const old=base?decodeScorePayload(JSON.parse(base.payload)):null;
      if(!old||old.blob.sha256!==fingerprint.sha256||old.blob.bytes!==fingerprint.bytes){
        pdfCandidates++;
        if(!unique.has(fingerprint.sha256)){unique.add(fingerprint.sha256);estimatedPdfBytes+=fingerprint.bytes;}
      }
    }catch{unreadable++;}
    onScan?.(i+1,chosen.length);
  }
  return {accountId:binding.accountId,rootId:binding.rootId,scores,setlists,options:{...options},estimatedPdfBytes,pdfCandidates,unreadable};
}
function expectedBulkSkip(error:unknown):boolean{
  const m=error instanceof Error?error.message:"";
  return /cloud score has changed|competing cloud supplement|cloud setlist has competing|local score (changed|unavailable)|local setlist changed|setlist changed during|referenced score requires reconciliation|referenced local score unavailable|publish every referenced score|resolve the score version|local and cloud PDF versions differ|local cloud file unavailable|invalid score content fingerprint|download the score before/i.test(m);
}
export async function uploadBulkLibrary(plan:BulkPlan,cancel:()=>boolean,report:(progress:BulkProgress)=>void):Promise<BulkProgress>{
  return exclusive(async()=>{
    const s=await openSession();
    if(s.binding.accountId!==plan.accountId||s.binding.rootId!==plan.rootId)throw Error("Cloud account changed; prepare a new estimate.");
    if(cancel())return runBulkTasks(makeBulkTasks(plan),async()=>false,cancel,report);
    await drain(s);
    const quota=await s.provider.getQuota();
    await rememberQuota(s.binding,quota).catch(()=>{});
    if(quota.limitBytes!==undefined&&quota.usedBytes!==undefined&&quota.limitBytes-quota.usedBytes<plan.estimatedPdfBytes)
      throw Error("Estimated PDF uploads exceed available Google Drive storage. Free space or select fewer scores.");
    return runBulkTasks(makeBulkTasks(plan),async task=>{
      try{
        // Pull/push between items: every completed item is durable before moving on.
        await drain(s);
        let changed:boolean;
        if(task.kind==="score")changed=await publishScoreInSession(s,task.score.id,task.score.cloudId);
        else if(task.kind==="extra")changed=await publishExtraInSession(s,task.score.cloudId,task.extra,true);
        else changed=await publishSetlistInSession(s,task.setlist.id,task.setlist.cloudId,false);
        await drain(s);
        return changed;
      }catch(e){if(e instanceof BulkSkip||expectedBulkSkip(e))throw new BulkSkip(e instanceof Error?e.message:"Item requires reconciliation.");throw e;}
    },cancel,report);
  });
}

const missingDownloadCursor = new Map<string,string>();
/** Pull missing scores and their supplements using the same guarded import path as manual downloads. */
async function pullMissingScores(s:Session,canContinue:()=>boolean,limit=Infinity,onItem:(changed:number,error?:unknown)=>void=()=>{}){
  const store=new RevisionStore(s.db,s.scope);
  const key=scopeKey(s.scope)+":missing-scores";
  const ids=rotateMissingDownloads(await missingCloudEntityIds(s.db,s.scope,"score"),missingDownloadCursor.get(key));
  let count=0,succeeded=0;
  for(const {entity_id:id} of ids){
    if(!canContinue()||count>=limit||(limit!==Infinity&&!await automaticSyncEnabled(s.binding)))break;
    const h=await store.resolve({kind:"score",id});
    if(h.status!=="current"||h.head.operation!=="put")continue;
    count++;
    missingDownloadCursor.set(key,id);
    setCloudRefreshStage(`Downloading cloud scores · ${count} attempted this pass`);
    try{await downloadScoreInSession(s,id,h.head.revisionId);succeeded++;onItem(1);}
    catch(error){onItem(0,error);continue;}
    for(const kind of ["annotation-document","score-bookmarks","score-labels"] as const){
      if(!canContinue())break;
      try{const extra=await store.resolve({kind,id});if(extra.status==="current"&&extra.head.operation==="put"){await downloadExtraInSession(s,id,kind,extra.head.revisionId);onItem(1);}else if(extra.status==="conflict")onItem(0,new BulkSkip("Supplement requires review"));}
      catch(error){onItem(0,error);}
    }
  }
  return shouldContinueDownloads(count,succeeded,limit,ids.length);
}
async function pullMissingSetlists(s:Session,canContinue:()=>boolean,limit=Infinity,onItem:(changed:number,error?:unknown)=>void=()=>{}){
  const store=new RevisionStore(s.db,s.scope);
  const key=scopeKey(s.scope)+":missing-setlists";
  const ids=rotateMissingDownloads(await missingCloudEntityIds(s.db,s.scope,"setlist"),missingDownloadCursor.get(key));
  let count=0,succeeded=0;
  for(const {entity_id:id} of ids){
    if(!canContinue()||count>=limit||(limit!==Infinity&&!await automaticSyncEnabled(s.binding)))break;
    const h=await store.resolve({kind:"setlist",id});
    if(h.status!=="current"||h.head.operation!=="put")continue;
    count++;
    missingDownloadCursor.set(key,id);
    setCloudRefreshStage(`Downloading cloud setlists · ${count} attempted this pass`);
    try{
      const payload=await withoutDeletedScores(s.db,s.scope,decodeSetlist(h.head.value));
      await s.db.withExclusiveTransactionAsync(async tx=>{
        const latest=await new RevisionStore(tx,s.scope).resolve({kind:"setlist",id});
        if(latest.status!=="current"||latest.head.revisionId!==h.head.revisionId)throw new BulkSkip("Setlist changed; retry.");
        if(await isLocallyDeleted(tx,"setlist",id))throw new BulkSkip("Setlist was deleted locally");
        await importNewSetlist(tx,id,payload);await saveSetlistBaseline(tx,s.scope,h.head);
      });
      clearCachedCatalogue();succeeded++;onItem(1);
    }catch(error){onItem(0,error);}
  }
  return shouldContinueDownloads(count,succeeded,limit,ids.length);
}
/** Full-library foreground reconciliation (push and pull); selected-score publication remains separate. */
export async function syncEntireLibrary(cancel:()=>boolean,report:(progress:BulkProgress)=>void):Promise<BulkProgress>{
 return exclusive(async()=>{
  const s=await openSession();await drain(s);await applyScoreDeletions(s);await applySetlistDeletions(s.db,s.scope);await drain(s);await discoverPdfs(s,true,()=>!cancel());await reconcileExistingScores(s.db,s.scope,true);
  const store=new RevisionStore(s.db,s.scope);
  const initial=await view(s);
  const total=initial.local.length+initial.remote.filter(x=>!initial.local.some(y=>y.cloudId===x.id)).length+initial.localSetlists.length+initial.remoteSetlists.filter(x=>!initial.localSetlists.some(y=>y.cloudId===x.id)).length;
  const p:BulkProgress={done:0,total,published:0,unchanged:0,skipped:0,current:"Preparing",issues:[],cancelled:false,stopped:false};
  const emit=()=>report({...p,issues:[...p.issues]});
  const issue=(label:string,e:unknown)=>{p.skipped++;if(p.issues.length<100)p.issues.push(label+": "+safeBulkMessage(e));};
  const scores=new Map(initial.local.map(x=>[x.cloudId,{id:x.id,title:x.title}]));
  for(const x of initial.remote)if(!scores.has(x.id))scores.set(x.id,{id:0,title:x.title});
  for(const [id,row] of scores){
    if(cancel())break;p.current=row.title;emit();let changed=false,failed=false;
     if(await isLocallyDeleted(s.db,"score",id)){p.unchanged++;p.done++;emit();continue;}
    try{
      const h=await store.resolve({kind:"score",id});const b=await baseline(s.db,s.scope,id);
      if(h.status==="conflict"||(h.status==="current"&&h.head.operation==="delete"))throw new BulkSkip("Score requires review");
      if(h.status==="current"&&(!row.id||h.head.revisionId!==b?.revision_id)){await downloadScoreInSession(s,id,h.head.revisionId);changed=true;}
      else if(row.id)changed=await publishScoreInSession(s,row.id,id);
      else throw new BulkSkip("Score unavailable");
      for(const kind of ["annotation-document","score-bookmarks","score-labels"] as const){
        if(cancel())break;
        try{const extra=await store.resolve({kind,id});const prior=await extraBaseline(s.db,s.scope,kind,id);
          if(extra.status==="conflict"||(extra.status==="current"&&extra.head.operation==="delete"))throw new BulkSkip("Supplement requires review");
          if(extra.status==="current"&&extra.head.revisionId!==prior?.revision_id){await downloadExtraInSession(s,id,kind,extra.head.revisionId);changed=true;}
          else if(await publishExtraInSession(s,id,kind,true))changed=true;
        }catch(e){failed=true;issue(row.title,e);}
      }
      await drain(s);
    }catch(e){failed=true;issue(row.title,e);}
    if(changed)p.published++;else if(!failed)p.unchanged++;p.done++;emit();
  }
  for(const row of initial.localSetlists){
    if(cancel())break;p.current=row.name;emit();
    try{if(await publishSetlistInSession(s,row.id,row.cloudId,false))p.published++;else p.unchanged++;await drain(s);}catch(e){issue(row.name,e);}p.done++;emit();
  }
  for(const row of initial.remoteSetlists.filter(x=>!initial.localSetlists.some(y=>y.cloudId===x.id))){
    if(cancel())break;p.current=row.name;emit();
    try{const h=await store.resolve({kind:"setlist",id:row.id});if(h.status!=="current"||h.head.operation!=="put")throw new BulkSkip("Setlist requires review");
      const revision=h.head;
      const payload=await withoutDeletedScores(s.db,s.scope,decodeSetlist(revision.value));
      await s.db.withExclusiveTransactionAsync(async tx=>{if(await isLocallyDeleted(tx,"setlist",row.id))throw new BulkSkip("Setlist was deleted locally");await importNewSetlist(tx,row.id,payload);await saveSetlistBaseline(tx,s.scope,revision);});p.published++;
    }catch(e){issue(row.name,e);}p.done++;emit();
  }
  p.cancelled=cancel();p.current=p.cancelled?"Cancelled — completed transfers retained":"Finished";clearCachedCatalogue();notifyCloudChanges();emit();return p;
 });
}
/** Foreground-only, opt-in incremental pass. New PDFs may be uploaded; remote-only
 * PDFs are downloaded in bounded foreground batches. Existing setlists are published only
 * if previously linked, because independent folder/entry identities need review.
 * Rotate local scores across bounded passes to avoid monopolizing the UI. */
const autoOffsets=new Map<string,number>();
export async function runAutomaticSync(canContinue:()=>boolean):Promise<boolean>{
 if(running||autoPaused||!canContinue())return false;
 const binding=await getCloudBinding();
 if(!binding?.enabled||!await automaticSyncEnabled(binding)||running||!canContinue())return false;
 let moreDownloads=false;
 const status:AutoStatus={at:Date.now(),checked:0,changed:0,needsReview:0,message:"Up to date"};
 try{
  await exclusive(async()=>{
    if(!canContinue())return;
    const s=await openSession(false,true,setCloudRefreshStage);
    setCloudRefreshStage("Checking cloud revisions…");
    await drain(s);
    const scoreDeletionResult=await applyScoreDeletions(s);status.changed+=scoreDeletionResult.changed;status.needsReview+=scoreDeletionResult.needsReview;
    const deletionResult=await applySetlistDeletions(s.db,s.scope);status.changed+=deletionResult.changed;status.needsReview+=deletionResult.needsReview;
    try{status.changed+=await discoverPdfs(s,false,canContinue);}catch{discoveryAuthorization=undefined;status.needsReview++;}
    status.changed+=await reconcileExistingScores(s.db,s.scope);
    const keepGoing=()=>canContinue();
    moreDownloads=await pullMissingScores(s,keepGoing,12,(changed,error)=>{status.changed+=changed;if(error)status.needsReview++;});
    // Prioritize the incoming backlog. A productive batch is followed by another
    // foreground pass; normal outgoing work resumes when this backlog clears.
    if(moreDownloads){status.message="More cloud downloads queued";return;}
    setCloudRefreshStage("Synchronising local changes…");
    const rows=await s.db.getAllAsync<LocalCloudScore>("SELECT id,cloud_id AS cloudId,title FROM music WHERE uri<>'' ORDER BY id");
    const key=scopeKey(s.scope),offset=(autoOffsets.get(key)??0)%Math.max(1,rows.length);
    const ordered=[...rows.slice(offset),...rows.slice(0,offset)].slice(0,12);
    const store=new RevisionStore(s.db,s.scope);
    const review=(error:unknown)=>{
      const m=error instanceof Error?error.message:"";
      if(error instanceof BulkSkip||expectedBulkSkip(error)||/unsynced changes|manual reconciliation|no sync baseline|competing|different identity|local annotations changed|local bookmarks changed|local labels changed|cloud supplement is for a different PDF/i.test(m)){status.needsReview++;return;}
      throw error;
    };
    for(const row of ordered){
      if(!canContinue()||!await automaticSyncEnabled(binding))break;
      try{
        const head=await store.resolve({kind:"score",id:row.cloudId});
        const base=await baseline(s.db,s.scope,row.cloudId);
        if(head.status==="conflict"||(head.status==="current"&&head.head.operation==="delete"))throw new BulkSkip("Score requires review");
        if(head.status==="current"&&base?.revision_id!==head.head.revisionId){
          if(!base)throw new BulkSkip("Score identity requires review");
          await downloadScoreInSession(s,row.cloudId,head.head.revisionId);status.changed++;
        }else if(await publishScoreInSession(s,row.id,row.cloudId))status.changed++;
        for(const kind of ["annotation-document","score-bookmarks","score-labels"] as const){
          if(!canContinue())break;
          try{
            const h=await store.resolve({kind,id:row.cloudId});
            const prior=await extraBaseline(s.db,s.scope,kind,row.cloudId);
            if(h.status==="conflict"||(h.status==="current"&&h.head.operation==="delete"))throw new BulkSkip("Supplement requires review");
            if(h.status==="current"&&h.head.revisionId!==prior?.revision_id){await downloadExtraInSession(s,row.cloudId,kind,h.head.revisionId);status.changed++;}
            else if(await publishExtraInSession(s,row.cloudId,kind,true))status.changed++;
          }catch(error){review(error);}
        }
      }catch(error){review(error);}
      status.checked++;
      // Durable journal before continuing. Publish newly recorded revisions in one
      // bounded batch, rather than repeated full catalogue refreshes per extra.
      await drain(s);
      autoOffsets.set(key,(offset+status.checked)%Math.max(1,rows.length));
    }
    if(canContinue()&&await automaticSyncEnabled(binding)){
      const setlists=await s.db.getAllAsync<LocalSetlist>("SELECT id,cloud_id AS cloudId,name FROM setlists ORDER BY id");
      const skey=key+":setlists",start=(autoOffsets.get(skey)??0)%Math.max(1,setlists.length);
      const batch=[...setlists.slice(start),...setlists.slice(0,start)].slice(0,3);
      let count=0;
      for(const row of batch){
        if(!canContinue())break;
        try{
          const base=await extraBaseline(s.db,s.scope,"setlist",row.cloudId);
          if(base&&await publishSetlistInSession(s,row.id,row.cloudId,false))status.changed++;
        }catch(error){review(error);}
        count++;await drain(s);
        autoOffsets.set(skey,(start+count)%Math.max(1,setlists.length));
      }
    }
    if(canContinue()&&await automaticSyncEnabled(binding)){
      const moreSetlists=await pullMissingSetlists(s,canContinue,3,(changed,error)=>{status.changed+=changed;if(error)status.needsReview++;});
      moreDownloads=moreDownloads||moreSetlists;
    }
    status.message=moreDownloads?"More cloud downloads queued":status.needsReview?"Some items need review":"Foreground sync pass complete";
  },"automatic");
 }catch(error){
   moreDownloads=false;
   cachedAuthorization=undefined;
   const message=error instanceof Error?error.message:"";
   const code=(error as {code?:string}|null)?.code??"";
   autoPaused=/ERR_AUTH_CANCELLED|ERR_DRIVE_SCOPE|ERR_AUTH_INTERACTION_REQUIRED/.test(code)||/authorization was cancelled|permission was not granted|different Google account|cloud library missing or multiple/i.test(message);
   status.message=autoPaused?"Automatic sync paused. Refresh cloud library to reconnect.":"Automatic sync interrupted. Retrying at the next check.";
 }finally{
   status.at=Date.now();await saveAutoStatus(binding,status).catch(()=>{});notifyCloudChanges();
 }
 return moreDownloads&&canContinue();
}

/** Explicitly reconcile details for a verified, linked copy that has no
 * baseline. The local PDF, numeric ID and all score supplements stay intact. */
export async function resolveScoreIdentityDetails(id:string,expectedRevision:string,choice:"local"|"cloud"):Promise<CloudView>{
 return exclusive(async()=>{
  const s=await openSession();await drain(s);
  const row=await s.db.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
  const h=await new RevisionStore(s.db,s.scope).resolve({kind:"score",id});
  if(!row||h.status!=="current"||h.head.operation!=="put"||h.head.revisionId!==expectedRevision||await baseline(s.db,s.scope,id))throw Error("Score review changed; refresh.");
  const remote=decodeScorePayload(h.head.value);
  const fp=await fingerprintFile(row.uri);
  if(fingerprintKey({...fp,objectId:"local"})!==fingerprintKey(remote.blob))throw Error("The local and cloud PDFs differ.");
  const local=await rowPayload(row,remote.blob);
  await s.db.withExclusiveTransactionAsync(async tx=>{
    const now=await tx.getFirstAsync<Row>(localQuery+" WHERE m.cloud_id=?",id);
    const current=await new RevisionStore(tx,s.scope).resolve({kind:"score",id});
    if(!now||now.id!==row.id||now.uri!==row.uri||!sameScoreContent(await rowPayload(now,remote.blob),local)||current.status!=="current"||current.head.revisionId!==expectedRevision||await baseline(tx,s.scope,id))throw Error("Score changed during review.");
    if(choice==="cloud"){
      await tx.runAsync("UPDATE music SET title=?,original_filename=?,is_favourite=?,updated_at=datetime('now') WHERE id=?",remote.title,remote.originalFilename,remote.favourite?1:0,now.id);
      await writeMetadata(tx,now.id,remote);
      await saveBaseline(tx,s.scope,h.head,remote);
    }else{
      const rev:CloudRevision={schemaVersion:1,entity:{kind:"score",id},revisionId:randomUUID(),deviceId:s.device,parentRevisionIds:[expectedRevision],operation:"put",value:scoreWireValue(local)};
      await new RevisionStore(tx,s.scope).recordLocal(rev);await saveBaseline(tx,s.scope,rev,local);
    }
  });
  await drain(s);clearCachedCatalogue();return view(s);
 });
}
