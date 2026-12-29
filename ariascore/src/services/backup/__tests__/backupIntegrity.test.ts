import * as routineRepo from '../../practice/routines';
import * as activityRepo from '../../practice/activityRepository';
import * as eventsRepo from '../../events/repository';
import * as practice from "../../practice/repository";
import { migratePracticePriority } from '../../practice/schema';
import { weightedMinutes } from '../../practice/priority';
import * as repertoires from '../../practice/repertoires';
import type { SQLiteDatabase } from "expo-sqlite";

import {
  loadAnnotations,
  loadAnnotationDocument,
  loadVisibleAnnotations,
  recoverAnnotationRestore,
  saveAnnotations,
  snapshotAnnotations,
} from "../../annotations/annotationRepository";
import { defaultAnnotationPreferences, loadAnnotationPreferences, saveAnnotationPreferences } from "../../annotations/annotationPreferences";
import type { AnnotationObject, StrokeAnnotation } from "../../annotations/types";
import { BackupExportService } from "../backup.export.service";
import { BackupImportService } from "../backupImportService";
import { BackupRepository } from "../backup.repository";
import { getCachedCatalogue, getCatalogueCacheGeneration, setCachedCatalogue } from "../../../../utils/library/cache";
import { duplicateSetlist } from "../../../../utils/setlists/duplication";
import { getSetlistEntries, updateSetlistSections, getDatabase, initDB, resetDatabase } from "../../../../utils/database";

type SqlValue = string | number | null;
type TestSqlite = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    run: (...args: SqlValue[]) => unknown;
    get: (...args: SqlValue[]) => unknown;
    all: (...args: SqlValue[]) => unknown[];
  };
};

const mockNativeSqlite = process.getBuiltinModule?.("node:sqlite") as
  { DatabaseSync: new (path: string) => TestSqlite } | undefined;
const mockFiles = new Map<string, string>();
const mockDirectories = new Set<string>();
let mockNextTransactionFailure: string | undefined;
let mockNextWriteFailure: string | undefined;
let mockBeforeLibraryCommit: (() => Promise<void>) | undefined;
let mockJournalCleanupFailure = false;
let mockAnnotationReadFailure = false;
let mockPendingSave: Promise<void> | undefined;
let mockManifest: Record<string, unknown>;
let mockLibrary: Record<string, unknown>;
let mockArchivePdfs: Record<string, string> = {};

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getAllKeys: async () => [],
    getItem: async () => null,
    removeItem: async () => {},
  },
}));

jest.mock("expo-crypto", () => ({ randomUUID: () => String(Math.random()) }));
jest.mock("expo-application", () => ({}));
jest.mock("expo-document-picker", () => ({}));
jest.mock("../../../../utils/troubleshooting", () => ({}));
jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: async (name: string) => {
    const db = new mockNativeSqlite!.DatabaseSync(":memory:");
    const parameters = (args: (SqlValue | SqlValue[])[]) => args.flat();
    const connection = {
      execAsync: async (sql: string) => {
        if (mockJournalCleanupFailure && sql.includes("DELETE FROM annotation_restore_pending")) {
          throw new Error("Injected journal cleanup failure");
        }
        db.exec(sql);
      },
      getFirstAsync: async (sql: string, ...args: (SqlValue | SqlValue[])[]) =>
        db.prepare(sql).get(...parameters(args)) ?? null,
      getAllAsync: async (sql: string, ...args: (SqlValue | SqlValue[])[]) => {
        if (mockAnnotationReadFailure && sql.includes("annotations_json")) {
          throw new Error("Injected annotation read failure");
        }
        return db.prepare(sql).all(...parameters(args));
      },
      runAsync: async (sql: string, ...args: (SqlValue | SqlValue[])[]) => {
        if (sql.includes("ON CONFLICT(music_id)")) await mockPendingSave;
        if (mockNextWriteFailure === name && sql.includes("INSERT INTO document_annotations")) {
          mockNextWriteFailure = undefined;
          throw new Error("Injected annotation insert failure");
        }
        const result = db.prepare(sql).run(...parameters(args)) as { lastInsertRowid: number | bigint; changes: number | bigint };
        return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
      },
      withExclusiveTransactionAsync: async (task: (transaction: unknown) => Promise<void>) => {
        db.exec("BEGIN");
        try {
          await task(connection);
          if (name === "ariascore.db" && mockBeforeLibraryCommit) {
            await mockBeforeLibraryCommit();
          }
          if (mockNextTransactionFailure === name) {
            mockNextTransactionFailure = undefined;
            throw new Error("Injected commit failure");
          }
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
      withTransactionAsync: async (task: () => Promise<void>) => {
        await connection.withExclusiveTransactionAsync(task);
      },
    };
    return connection;
  },
}));

jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///cache/",
  documentDirectory: "file:///documents/",
  EncodingType: { UTF8: "utf8" },
  getInfoAsync: async (uri: string) => {
    if (mockDirectories.has(uri)) return { exists: true, isDirectory: true };
    const data = mockFiles.get(uri);
    return data === undefined ? { exists: false } : { exists: true, size: data.length };
  },
  makeDirectoryAsync: async (uri: string) => { mockDirectories.add(uri); },
  readAsStringAsync: async (uri: string) => mockFiles.get(uri),
  writeAsStringAsync: async (uri: string, data: string) => { mockFiles.set(uri, data); },
  deleteAsync: async (uri: string) => {
    mockFiles.delete(uri);
    if (mockDirectories.delete(uri)) {
      for (const file of mockFiles.keys()) {
        if (file.startsWith(`${uri}/`)) mockFiles.delete(file);
      }
    }
  },
  copyAsync: async ({ from, to }: { from: string; to: string }) => {
    const content = mockFiles.get(from);
    if (content === undefined) throw new Error("Missing source file");
    mockFiles.set(to, content);
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    const content = mockFiles.get(from);
    if (content === undefined) throw new Error("Missing source file");
    mockFiles.set(to, content);
    mockFiles.delete(from);
  },
}));

jest.mock("react-native-zip-archive", () => ({
  zip: async (source: string, target: string) => {
    const base = `file://${source}`;
    mockManifest = JSON.parse(mockFiles.get(`${base}/manifest.json`)!);
    mockLibrary = JSON.parse(mockFiles.get(`${base}/library.json`)!);
    mockArchivePdfs = Object.fromEntries([...mockFiles]
      .filter(([uri]) => uri.startsWith(`${base}/scores/`))
      .map(([uri, content]) => [uri.slice(`${base}/scores/`.length), content]));
    mockFiles.set(`file://${target}`, "ZIP");
    return target;
  },
  unzip: async (_archive: string, target: string) => {
    mockFiles.set(`file://${target}/manifest.json`, JSON.stringify(mockManifest));
    mockFiles.set(`file://${target}/library.json`, JSON.stringify(mockLibrary));
    for (const [name, pdf] of Object.entries(mockArchivePdfs)) {
      mockFiles.set(`file://${target}/scores/${name}`, pdf);
    }
  },
}));

const pen: StrokeAnnotation = {
  id: "pen-1",
  pageIndex: 0,
  type: "pen",
  color: "#103040",
  opacity: 1,
  strokeWidth: 0.005,
  points: [{ x: 0.25, y: 0.2, pressure: 0.8 }, { x: 1, y: 0 }],
  createdAt: 100,
  updatedAt: 200,
};
const highlighter: StrokeAnnotation = {
  ...pen,
  id: "highlighter-1",
  pageIndex: 3,
  type: "highlighter",
  color: "#F2BE47",
  opacity: 0.3,
  strokeWidth: 0.03,
};

const oldPdf = "file:///documents/scores/old.pdf";
const newPdf = "file:///documents/scores/source.pdf";
const restoreOptions = { mode: "replace" } as const;

function asLegacyBackup(version: 2 | 3) {
  mockManifest.formatVersion = version;
  const stats = mockManifest.statistics as Record<string, number>;
  delete stats.setlistFolderCount;
  delete stats.setlistFolderMembershipCount;
  delete mockLibrary.setlistFolders;
  delete mockLibrary.setlistFolderMemberships;
  for (const key of ["setlists", "setlistItems"]) {
    for (const row of mockLibrary[key] as Record<string, unknown>[]) delete row.notes;
  }
}

function annotationSnapshot() {
  return snapshotAnnotations(async () => undefined).then((result) => result.annotations);
}

// Node 22+ provides real SQLite for the integration tests without app dependencies.
(mockNativeSqlite ? describe : describe.skip)("backup integrity with real SQLite and mocked archive I/O", () => {
  let db: SQLiteDatabase;
  let repository: BackupRepository;
  let exporter: BackupExportService;
  let importer: BackupImportService;

  beforeAll(async () => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
    await initDB();
    db = await getDatabase();
    repository = new BackupRepository(db);
    exporter = new BackupExportService(repository);
    importer = new BackupImportService(repository);
  });

  afterAll(() => jest.restoreAllMocks());

  beforeEach(async () => {
    await db.execAsync("DELETE FROM music_events; DELETE FROM practice_routine_items; DELETE FROM practice_routines; DELETE FROM practice_activity_logs; DELETE FROM practice_repertoire_members; DELETE FROM practice_repertoires; DELETE FROM practice_sessions; DELETE FROM practice_targets;");
    await db.execAsync("DELETE FROM setlist_folders WHERE parent_id IS NOT NULL");
    await db.execAsync("DELETE FROM setlist_folders");
    for (const table of ["music", "setlists", "labels", "reader_settings"]) {
      await db.execAsync(`DELETE FROM ${table}`);
    }
    await saveAnnotations(1, [pen]);
    await saveAnnotations(2, [highlighter]);
    await saveAnnotations(99, []);
    mockFiles.clear();
    mockFiles.set(oldPdf, "%PDF pen");
    mockFiles.set(newPdf, "%PDF highlighter");
    await db.runAsync(
      `INSERT INTO music (id, title, uri, original_filename, is_favourite, last_opened_at)
        VALUES (1, 'Pen', ?, 'pen.pdf', 1, '2026-01-01'), (2, 'Highlight', ?, 'highlight.pdf', 0, '2026-01-02')`,
      oldPdf, newPdf
    );
    await db.execAsync(`
      INSERT INTO music_metadata (id, title, document_type, composer, page_count)
        VALUES (1, 'Pen', 'Single Work', 'Composer', 5), (2, 'Highlight', 'Single Work', NULL, 5);
      INSERT INTO setlists (id, name, notes, last_opened_at)
        VALUES (7, 'Practice', 'Tune before the set', '2026-02-01');
      INSERT INTO music_setlists (id, music_id, setlist_id, position, entry_title, notes, start_page, end_page)
        VALUES (6, 2, 7, 1, 'Excerpt', 'Watch repeat signs', 2, 4);
      INSERT INTO setlist_folders (id, name, parent_id)
        VALUES (1, 'Shared', NULL), (10, 'Concerts', NULL), (11, 'Rehearsals', NULL),
               (3, 'shared', 10), (4, 'Shared', 11);
      INSERT INTO setlist_folder_memberships (folder_id, setlist_id)
        VALUES (3, 7), (4, 7);
      INSERT INTO setlist_progress (setlist_id, setlist_entry_id, page_number) VALUES (7, 6, 3);
      INSERT INTO music_bookmarks (id, music_id, page_number, label, created_at)
        VALUES (9, 1, 2, 'Start here', '2026-01-01');
      INSERT INTO labels (id, name, colour) VALUES (8, 'Recital', '#ff0000');
      INSERT INTO music_labels (music_id, label_id) VALUES (1, 8);
      INSERT INTO reader_settings (key, value) VALUES ('reader', '1');
      INSERT INTO music_settings (music_id, key, value) VALUES (1, 'score', '2');
      INSERT INTO setlist_settings (setlist_id, key, value) VALUES (7, 'setlist', '3');
    `);
  });

  test("practice targets, completed reviews and pending timers round-trip through backup", async () => {
    const score=(await practice.listScores()).find(s=>s.id===1)!;
    const whole=await practice.createTarget(score,"Whole score",null,null,null);
    const pedals=await practice.createTarget(score,"Pedals",2,4,["pedals"],5);
    const same=await practice.createTarget(score,"Duplicate",2,4,["pedals","pedals"],5);
    expect(same.id).toBe(pedals.id);
    expect((await practice.listTargets()).length).toBe(2);
    await expect(practice.createTarget(score,"Bad range",4,6,null,5)).rejects.toThrow();
    await practice.saveProfile(pedals.id,{...practice.defaultProfile,phase:"acquisition",difficulty:5,proficiency:2});
    const id=await practice.startSession(pedals);
    await expect(practice.startSession(whole)).rejects.toThrow();
    await practice.resumeSession(id);
    await practice.checkpoint(id,120,true);
    await practice.resumeSession(id);
    await practice.checkpoint(id,150,true);
    await practice.requestReview(id,150);
    await practice.completeSession(id,"good","Practised slowly",60,"2026-12-21");
    await expect(practice.completeSession(id,"good","",null,"2026-12-21")).rejects.toThrow();
    expect(await practice.getTarget(pedals.id)).toMatchObject({last_reviewed_on:"2026-12-21"});
    expect(await practice.getTarget(whole.id)).toMatchObject({last_reviewed_on:null});
    const pending=await practice.startSession(whole);
    await practice.resumeSession(pending);
    await practice.checkpoint(pending,22);
    const {uri}=await exporter.createBackup();
    await practice.discardSession(pending);
    await importer.restoreBackup(uri,restoreOptions);
    expect(await practice.history()).toEqual([expect.objectContaining({id,active_seconds:150,outcome:"good",notes:"Practised slowly",achieved_tempo:60})]);
    expect(await practice.pendingSession()).toMatchObject({id:pending,active_seconds:22,status:"paused"});
    await db.runAsync("DELETE FROM music WHERE id=?",1);
    expect(await practice.listTargets()).toEqual([]);
    expect(await practice.pendingSession()).toBeNull();
    expect(await practice.history()).toEqual([expect.objectContaining({target_id:null,score_title:"Pen",active_seconds:150})]);
  });

  test("journal and events round-trip, influence planning only and unlink safely", async()=>{
    const score=(await practice.listScores()).find(s=>s.id===1)!;
    const target=await practice.createTarget(score,"Whole score",null,null,null);
    const repertoire=await repertoires.createRepertoire("custom","Sunday music");
    await repertoires.addMember(repertoire,target.id);
    const routine=await routineRepo.createRoutine("Saturday organ practice",[{target_id:target.id,minutes:20,entry_label:null},{target_id:target.id,minutes:10,entry_label:"Full run"}]);
    expect(routineRepo.routinePlan((await routineRepo.listRoutines())[0],"2026-12-28",new Set([target.id])).items).toEqual([{targetId:target.id,minutes:"20",entryLabel:undefined},{targetId:target.id,minutes:"10",entryLabel:"Full run"}]);
    const day=practice.localToday();
    await activityRepo.saveActivity({day,category:"Technique",title:"Pedal scales",active_seconds:300,notes:"Steady tempo"},"activity");
    await eventsRepo.saveEvent({day:"2027-01-03",kind:"Service",title:"Sunday Eucharist",location:"Church",notes:"",repertoire_id:repertoire,status:"planned",start_time:"09:00",end_time:"10:30"},"event");
    const groups=await repertoires.listRepertoires();
    expect(repertoires.contextualTarget(target,groups,"2026-12-28",await eventsRepo.listEvents()).deadline_on).toBe("2027-01-03");
    expect(await practice.getTarget(target.id)).toMatchObject({deadline_on:null,retention_due_on:null});
    await practice.saveProfile(target.id,{...practice.defaultProfile,phase:"maintenance"});
    await db.runAsync("UPDATE practice_targets SET retention_interval_days=180 WHERE id=?",target.id);
    const {uri}=await exporter.createBackup();
    await activityRepo.deleteActivity("activity");
    await routineRepo.deleteRoutine(routine);
    await eventsRepo.deleteEvent("event");
    await importer.restoreBackup(uri,restoreOptions);
    expect(await routineRepo.listRoutines()).toEqual([expect.objectContaining({id:routine,items:[{target_id:target.id,minutes:20,entry_label:null},{target_id:target.id,minutes:10,entry_label:"Full run"}]})]);
    expect(await activityRepo.listActivities()).toEqual([expect.objectContaining({id:"activity",active_seconds:300})]);
    expect(await eventsRepo.listEvents()).toEqual([expect.objectContaining({id:"event",repertoire_id:repertoire,start_time:"09:00",end_time:"10:30"})]);
    expect(await practice.getTarget(target.id)).toMatchObject({retention_interval_days:180});
    await db.runAsync("DELETE FROM practice_repertoires WHERE id=?",repertoire);
    expect(await eventsRepo.listEvents()).toEqual([expect.objectContaining({id:"event",repertoire_id:null})]);
    expect(await practice.getTarget(target.id)).not.toBeNull();
    await db.runAsync("DELETE FROM practice_targets WHERE id=?",target.id);
    expect(await routineRepo.listRoutines()).toEqual([expect.objectContaining({id:routine,items:[]})]);
  });

  test("event programme linking is atomic and reuses linked repertoires", async()=>{
    const event={day:"2027-01-03",kind:"Service" as const,title:"Sunday Eucharist",location:"",notes:"",repertoire_id:null,status:"planned" as const};
    await expect(eventsRepo.saveEvent({...event,title:""},"invalid",7)).rejects.toThrow();
    expect(await repertoires.listRepertoires()).toEqual([]);
    await db.execAsync("CREATE TRIGGER abort_test_event BEFORE INSERT ON music_events BEGIN SELECT RAISE(ABORT, 'test save error'); END;");
    try {
      await expect(eventsRepo.saveEvent(event,"failed",7)).rejects.toThrow();
      expect(await repertoires.listRepertoires()).toEqual([]);
      expect(await practice.listTargets()).toEqual([]);
    } finally {await db.execAsync("DROP TRIGGER abort_test_event");}
    await eventsRepo.saveEvent(event,"one",7);
    await eventsRepo.saveEvent({...event,title:"Evening service"},"two",7);
    const groups=await repertoires.listRepertoires();
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({kind:"linked",setlist_id:7});
    expect((await eventsRepo.listEvents()).map(e=>e.repertoire_id)).toEqual([groups[0].id,groups[0].id]);
  });

  test("setlist-only events never create practice targets and retain their performance programme",async()=>{
    const event={day:"2027-01-03",kind:"Service" as const,title:"Sunday Eucharist",location:"",notes:"",repertoire_id:null,status:"planned" as const,setlist_id:7};
    await expect(eventsRepo.saveEvent({...event,setlist_id:999},"missing")).rejects.toThrow("Setlist unavailable");
    await eventsRepo.saveEvent(event,"standalone");
    await eventsRepo.saveEvent(event,"series",null,{repeat:{frequency:"Weekly",count:3}});
    expect(await practice.listTargets()).toEqual([]);
    expect(await repertoires.listRepertoires()).toEqual([]);
    expect(await eventsRepo.listEvents()).toHaveLength(4);
    expect((await eventsRepo.listEvents()).every(e=>e.setlist_id===7&&e.repertoire_id===null)).toBe(true);
    await eventsRepo.saveEvent(event,"standalone",7);
    const linked=(await repertoires.listRepertoires())[0];
    expect(linked.setlist_id).toBe(7);
    expect((await eventsRepo.listEvents()).find(e=>e.id==="standalone")).toMatchObject({setlist_id:7,repertoire_id:linked.id});
    // Existing repertoires must not be implicitly attached to new setlist-only events.
    await eventsRepo.saveEvent(event,"standalone");
    const rows=await eventsRepo.listEvents();
    expect(rows.every(e=>e.setlist_id===7&&e.repertoire_id===null)).toBe(true);
    expect(await repertoires.listRepertoires()).toHaveLength(1);
    const {uri}=await exporter.createBackup();
    await db.runAsync("DELETE FROM setlists WHERE id=?",7);
    expect((await eventsRepo.listEvents()).every(e=>e.setlist_id===null)).toBe(true);
    await importer.restoreBackup(uri,restoreOptions);
    expect(await eventsRepo.listEvents()).toEqual(rows);
    await eventsRepo.saveEvent(event,"standalone",7);
    await db.runAsync("DELETE FROM practice_repertoires WHERE id=?",linked.id);
    expect((await eventsRepo.listEvents()).find(e=>e.id==="standalone")).toMatchObject({setlist_id:7,repertoire_id:null});
  });

  test("event reminders persist through duplication, series updates and backup",async()=>{
    const fields={day:"2027-01-03",kind:"Service" as const,title:"Sunday service",location:"",notes:"",repertoire_id:null,status:"planned" as const,setlist_id:7,start_time:"09:00",reminder_minutes:60};
    await eventsRepo.saveEvent(fields,"reminder-series",null,{repeat:{frequency:"Weekly",count:3}});
    let events=await eventsRepo.listEvents();
    expect(events.map(e=>e.reminder_minutes)).toEqual([60,60,60]);
    const [first,second,third]=events;
    await eventsRepo.saveEvent({...second,reminder_minutes:1440},second.id,null,{followingFrom:"2027-01-04"});
    expect((await eventsRepo.listEvents()).map(e=>e.reminder_minutes)).toEqual([60,1440,1440]);
    await eventsRepo.saveEvent({...third,reminder_minutes:null},third.id);
    const {duplicateEventDraft}=require("../../events/model") as typeof import("../../events/model");
    await eventsRepo.saveEvent(duplicateEventDraft({...first,status:"completed"},"2027-02-01"),"duplicate");
    events=await eventsRepo.listEvents();
    expect(events.find(e=>e.id==="duplicate")).toMatchObject({series_id:null,setlist_id:7,repertoire_id:null,status:"planned",reminder_minutes:60});
    expect(await practice.listTargets()).toEqual([]);
    const {uri}=await exporter.createBackup();
    await db.runAsync("DELETE FROM music_events");
    await importer.restoreBackup(uri,restoreOptions);
    expect(await eventsRepo.listEvents()).toEqual(events);
  });

  test("recurring events share one repertoire, preserve exceptions and round-trip series IDs",async()=>{
    const event={day:"2027-01-03",kind:"Service" as const,title:"Sunday Eucharist",location:"Church",notes:"",repertoire_id:null,status:"planned" as const,start_time:"09:00",end_time:"10:30"};
    await db.execAsync("CREATE TRIGGER abort_repeat BEFORE INSERT ON music_events WHEN NEW.day='2027-01-10' BEGIN SELECT RAISE(ABORT, 'test series error'); END;");
    try{
      await expect(eventsRepo.saveEvent(event,"failed",7,{repeat:{frequency:"Weekly",count:5}})).rejects.toThrow();
      expect(await eventsRepo.listEvents()).toEqual([]);
      expect(await repertoires.listRepertoires()).toEqual([]);
    }finally{await db.execAsync("DROP TRIGGER abort_repeat");}
    await eventsRepo.saveEvent(event,"series-first",7,{repeat:{frequency:"Weekly",count:5}});
    let rows=await eventsRepo.listEvents();
    expect(rows.map(e=>e.day)).toEqual(["2027-01-03","2027-01-10","2027-01-17","2027-01-24","2027-01-31"]);
    const series=rows[0].series_id;
    expect(series).toBeTruthy();
    expect(new Set(rows.map(e=>e.series_id))).toEqual(new Set([series]));
    expect(new Set(rows.map(e=>e.repertoire_id)).size).toBe(1);
    expect(await repertoires.listRepertoires()).toHaveLength(1);
    const [first,second,third,fourth,fifth]=rows;
    await eventsRepo.saveEvent({...first,status:"completed"},first.id);
    await eventsRepo.saveEvent({...third,status:"cancelled"},third.id);
    await eventsRepo.saveEvent({...fourth,day:"2027-01-25"},fourth.id);
    await expect(eventsRepo.saveEvent({...second,day:"2027-01-11"},second.id,null,{followingFrom:"2027-01-04"})).rejects.toThrow();
    await eventsRepo.saveEvent({...second,title:"Sunday service",start_time:"08:30"},second.id,null,{followingFrom:"2027-01-04"});
    rows=await eventsRepo.listEvents();
    expect(rows.map(e=>[e.id,e.day,e.title,e.status,e.start_time])).toEqual([
      [first.id,"2027-01-03","Sunday Eucharist","completed","09:00"],
      [second.id,"2027-01-10","Sunday service","planned","08:30"],
      [third.id,"2027-01-17","Sunday Eucharist","cancelled","09:00"],
      [fourth.id,"2027-01-25","Sunday service","planned","08:30"],
      [fifth.id,"2027-01-31","Sunday service","planned","08:30"],
    ]);
    const {uri}=await exporter.createBackup();
    await eventsRepo.deleteEvent(second.id,"2027-01-04");
    expect((await eventsRepo.listEvents()).map(e=>e.id)).toEqual([first.id,third.id]);
    await importer.restoreBackup(uri,restoreOptions);
    expect(await eventsRepo.listEvents()).toEqual(rows);
    await eventsRepo.deleteEvent(fourth.id);
    expect((await eventsRepo.listEvents()).map(e=>e.id)).toEqual([first.id,second.id,third.id,fifth.id]);
    expect(await repertoires.listRepertoires()).toHaveLength(1);
    await expect(eventsRepo.deleteEvent(first.id,"2027-01-04")).rejects.toThrow();
  });

  test("linked and imported repertoires share excerpt targets, preserve order and round-trip", async()=>{
    const score=(await practice.listScores()).find(s=>s.id===2)!;
    const excerpt=await practice.createTarget(score,"My excerpt",2,4,null,5);
    await practice.saveProfile(excerpt.id,{...practice.defaultProfile,proficiency:4,phase:"refinement"});
    const linked=await repertoires.createRepertoire("linked","",7);
    expect(await db.getAllAsync("SELECT * FROM practice_repertoire_members")).toEqual([expect.objectContaining({repertoire_id:linked,target_id:excerpt.id})]);
    const imported=await repertoires.createRepertoire("imported","Snapshot",7);
    const custom=await repertoires.createRepertoire("custom","Organ");
    await repertoires.addMember(custom,excerpt.id);
    await repertoires.addMember(custom,excerpt.id);
    expect((await practice.listTargets()).length).toBe(1);
    let groups=await repertoires.listRepertoires(true);
    expect(groups.map(r=>({kind:r.kind, members:r.members.map(m=>m.target_id)}))).toEqual([{kind:"custom",members:[excerpt.id]},{kind:"linked",members:[excerpt.id]},{kind:"imported",members:[excerpt.id]}]);
    expect(await repertoires.createRepertoire("linked","",7)).toBe(linked);
    await db.execAsync(`INSERT INTO music_setlists(id,music_id,setlist_id,position,entry_title,start_page,end_page)
      VALUES(8,2,7,0,'Repeated excerpt',2,4),(9,1,7,3,'Final piece',NULL,NULL)`);
    groups=await repertoires.listRepertoires(true);
    const live=groups.find(r=>r.id===linked)!;
    expect(live.members.map(m=>m.label)).toEqual(["Repeated excerpt","Excerpt","Final piece"]);
    expect(live.members.slice(0,2).map(m=>m.target_id)).toEqual([excerpt.id,excerpt.id]);
    expect(groups.find(r=>r.id===imported)?.members.length).toBe(1);
    await repertoires.saveRepertoire(linked,{name:live.name,priority:"high",deadline_on:"2026-12-25",planned_minutes:40,archived:0});
    const raw=(await practice.getTarget(excerpt.id))!;
    const effective=repertoires.contextualTarget(raw,await repertoires.listRepertoires(),"2026-12-21");
    expect(effective).toMatchObject({priority:"high",deadline_on:"2026-12-25",proficiency:4});
    expect(raw).toMatchObject({priority:"normal",deadline_on:null,proficiency:4,label:"My excerpt"});
    const {uri}=await exporter.createBackup();
    await importer.restoreBackup(uri,restoreOptions);
    expect((await repertoires.listRepertoires(true)).find(r=>r.id===linked)).toMatchObject({kind:"linked",planned_minutes:40,priority:"high",members:live.members});
    await db.runAsync("DELETE FROM setlists WHERE id=?",7);
    expect((await repertoires.listRepertoires(true)).find(r=>r.id===linked)).toMatchObject({kind:"imported",setlist_id:null,members:live.members});
    await repertoires.removeMember(custom,0);
    expect((await repertoires.listRepertoires()).find(r=>r.id===custom)?.members).toEqual([]);
    expect(await practice.getTarget(excerpt.id)).toMatchObject({proficiency:4});
    await db.runAsync("DELETE FROM music WHERE id=?",2);
    expect((await repertoires.listRepertoires()).flatMap(r=>r.members).some(m=>m.target_id===excerpt.id)).toBe(false);
  });

  test("repertoire deadline context is reversible and linked refresh failures retain the last valid programme",async()=>{
    const id=await repertoires.createRepertoire("linked","",7);
    const group=(await repertoires.listRepertoires(true)).find(r=>r.id===id)!;
    const t=(await practice.getTarget(group.members[0].target_id))!;
    await repertoires.saveRepertoire(id,{name:group.name,priority:"high",deadline_on:"2026-12-25",planned_minutes:31,archived:0});
    const retained={...t,retention_due_on:"2027-01-01",retention_interval_days:12};
    const context=repertoires.contextualTarget(retained,await repertoires.listRepertoires(),"2026-12-21");
    expect(practice.planning(context,"2026-12-21")).toMatchObject({dueOn:"2026-12-23",reason:"performance-deadline"});
    await repertoires.saveRepertoire(id,{name:group.name,priority:"high",deadline_on:"2026-12-25",planned_minutes:31,archived:1});
    expect(repertoires.contextualTarget(retained,await repertoires.listRepertoires(),"2026-12-21")).toEqual(retained);
    await repertoires.saveRepertoire(id,{name:group.name,priority:"high",deadline_on:"2026-12-25",planned_minutes:31,archived:0});
    await db.execAsync("UPDATE music_setlists SET start_page=4,end_page=2 WHERE id=6");
    const broken=(await repertoires.listRepertoires(true)).find(r=>r.id===id)!;
    expect(broken.syncError).toBeTruthy();
    expect(broken.members).toEqual(group.members);
    expect([0,1,2].map(i=>repertoires.allocatedMinutes(31,3,i))).toEqual(["11","10","10"]);
  });

  test("legacy priority migration preserves shared targets and numeric levels round-trip",async()=>{
    const score=(await practice.listScores())[0];
    const target=await practice.createTarget(score,"Whole score",null,null,null);
    const id=await repertoires.createRepertoire("custom","Priority test");
    await repertoires.addMember(id,target.id);
    await db.execAsync("ALTER TABLE practice_targets DROP COLUMN priority_level; ALTER TABLE practice_repertoires DROP COLUMN priority_level;");
    await db.runAsync("UPDATE practice_targets SET priority='low' WHERE id=?",target.id);
    await db.runAsync("UPDATE practice_repertoires SET priority='high' WHERE id=?",id);
    await migratePracticePriority(db);
    expect(await practice.getTarget(target.id)).toMatchObject({priority:"low"});
    expect((await repertoires.listRepertoires())[0]).toMatchObject({priority:"high",members:[expect.objectContaining({target_id:target.id})]});
    await practice.saveProfile(target.id,{...practice.defaultProfile,priority:"very-low"});
    await repertoires.saveRepertoire(id,{name:"Priority test",priority:"very-high",deadline_on:null,planned_minutes:30,archived:0});
    await migratePracticePriority(db);
    expect(await practice.getTarget(target.id)).toMatchObject({priority:"very-low"});
    const {uri}=await exporter.createBackup();
    await importer.restoreBackup(uri,restoreOptions);
    expect(await practice.getTarget(target.id)).toMatchObject({priority:"very-low"});
    expect((await repertoires.listRepertoires())[0]).toMatchObject({priority:"very-high"});
    const plan=weightedMinutes(30,["very-low","normal","very-high"]).map(Number);
    expect(plan.reduce((a,b)=>a+b,0)).toBe(30);expect(plan[2]).toBeGreaterThan(plan[1]);expect(plan[1]).toBeGreaterThan(plan[0]);
  });

  test("discarded session leaves schedule unchanged and archive cannot strand a pending session",async()=>{
    const score=(await practice.listScores())[0];
    const target=await practice.createTarget(score,"Whole score",null,null,null);
    const id=await practice.startSession(target);
    await expect(practice.archiveTarget(target.id,true)).rejects.toThrow();
    await practice.discardSession(id);
    await practice.archiveTarget(target.id,true);
    expect(await practice.getTarget(target.id)).toMatchObject({archived:1,last_reviewed_on:null});
    expect(await practice.history()).toEqual([]);
  });

  test("round-trips hidden, locked and empty annotation layers and migrates legacy annotations", async () => {
    expect((await loadAnnotationDocument(1)).layers).toEqual([{id:"default",name:"Default",visible:true,locked:false}]);
    const layers = [{id:"default",name:"Original",visible:true,locked:true},{id:"practice",name:"Practice",visible:false,locked:false},{id:"empty",name:"Empty",visible:true,locked:false}];
    const annotations = [pen, {...highlighter, layerId:"practice"}];
    await saveAnnotations(1, annotations, layers);
    expect(await loadVisibleAnnotations(1)).toEqual([pen]);
    const {uri} = await exporter.createBackup();
    await saveAnnotations(1, [], [{id:"default",name:"Default",visible:true,locked:false}]);
    await importer.restoreBackup(uri, restoreOptions);
    expect(await loadAnnotationDocument(1)).toEqual({annotations,layers});
    expect(await loadVisibleAnnotations(1)).toEqual([pen]);
  });

  test("setlist sections preserve canonical order, excerpts, duplication and backup round-trip", async () => {
    await db.execAsync("INSERT INTO music_setlists(id,music_id,setlist_id,position) VALUES(8,1,7,2)");
    await updateSetlistSections(7, [{ id: 8, section_name: "Prelude" }, { id: 6, section_name: "Service" }]);
    const ordered = await getSetlistEntries(7);
    expect(ordered.map(e=>[e.id,e.position,e.section_name])).toEqual([[8,1,"Prelude"],[6,2,"Service"]]);
    expect(ordered[1]).toMatchObject({start_page:2,end_page:4});
    await expect(updateSetlistSections(7,[{id:6,section_name:"Invalid"}])).rejects.toThrow();
    expect(await getSetlistEntries(7)).toEqual(ordered);
    const copy = await duplicateSetlist(7,{name:"Programme copy",copyFolderMemberships:false,copyReaderSettings:false});
    expect((await getSetlistEntries(copy)).map(e=>[e.music_id,e.section_name,e.start_page,e.end_page])).toEqual(ordered.map(e=>[e.music_id,e.section_name,e.start_page,e.end_page]));
    const {uri} = await exporter.createBackup();
    await db.runAsync("UPDATE music_setlists SET section_name=NULL");
    await importer.restoreBackup(uri,restoreOptions);
    expect(await getSetlistEntries(7)).toEqual(ordered);
    expect((await getSetlistEntries(copy)).map(e=>e.section_name)).toEqual(["Prelude","Service"]);
  });

  test("round-trips annotations, favourites, folder memberships, notes, and library records twice", async () => {
    const { uri, manifest } = await exporter.createBackup();
    const originalLibrary = structuredClone(mockLibrary);
    expect(manifest.formatVersion).toBe(5);
    expect(mockLibrary.setlists).toEqual([expect.objectContaining({ notes: "Tune before the set" })]);
    expect(mockLibrary.setlistItems).toEqual([expect.objectContaining({ notes: "Watch repeat signs" })]);
    expect(mockLibrary.setlistFolders).toEqual([
      expect.objectContaining({ id: 1, parentId: null }),
      expect.objectContaining({ id: 3, parentId: 10 }),
      expect.objectContaining({ id: 4, parentId: 11 }),
      expect.objectContaining({ id: 10, parentId: null }),
      expect.objectContaining({ id: 11, parentId: null }),
    ]);
    expect(mockLibrary.setlistFolderMemberships).toEqual([
      { folderId: 3, setlistId: 7 }, { folderId: 4, setlistId: 7 },
    ]);
    expect(manifest.statistics).toMatchObject({
      annotationCount: 2, annotatedScoreCount: 2, favouriteScoreCount: 1,
      setlistFolderCount: 5, setlistFolderMembershipCount: 2,
    });
    expect(JSON.stringify(mockLibrary)).not.toContain("file://");
    expect(JSON.stringify(mockManifest)).not.toContain("file://");

    await saveAnnotations(1, []);
    await saveAnnotations(2, []);
    for (const _ of [1, 2]) {
      const previousGeneration = getCatalogueCacheGeneration();
      setCachedCatalogue([]);
      const result = await importer.restoreBackup(uri, restoreOptions);
      setCachedCatalogue([], previousGeneration);
      expect(getCachedCatalogue()).toBeNull();
      expect(result).toMatchObject({
        restoredAnnotationCount: 2,
        restoredAnnotatedScoreCount: 2,
        restoredFavouriteScoreCount: 1,
        restoredSetlistFolderCount: 5,
        restoredSetlistFolderMembershipCount: 2,
        warnings: [],
      });
      expect(await loadAnnotations(1)).toEqual([pen]);
      expect(await loadAnnotations(2)).toEqual([highlighter]);
      await exporter.createBackup();
      expect(mockLibrary).toEqual(originalLibrary);
    }
    expect(mockFiles.has(oldPdf)).toBe(false);
  });

  test("round-trips symbols, text, positioned links, hotspots, and global preferences", async () => {
    const base = {
      pageIndex: 0, position: { x: 0.2, y: 0.8 }, size: 0.04,
      color: "#2266BB", opacity: 1, createdAt: 100, updatedAt: 200,
    };
    const objects: AnnotationObject[] = [
      { ...base, id: "symbol", type: "symbol", glyph: "accidentalSharp" },
      { ...base, id: "text", type: "text", text: "Watch the repeat", font: "serif" },
      { ...base, id: "marker", type: "link", appearance: "marker", targetPageIndex: 2, targetPosition: { x: 0.3, y: 0.6 } },
      { ...base, id: "hotspot", type: "link", appearance: "hotspot", targetPageIndex: 3 },
    ];
    const preferences = {
      ...defaultAnnotationPreferences,
      activeTool: "symbol" as const,
      tools: {
        ...defaultAnnotationPreferences.tools,
        symbol: { color: "#2266BB", width: 30, opacity: 1, glyph: "accidentalSharp" },
      },
      recentSymbols: ["accidentalSharp"],
      favoriteSymbols: ["articStaccatoAbove"],
      customColors: ["#2266BB"],
    };
    await saveAnnotations(1, [pen, ...objects]);
    await saveAnnotationPreferences(preferences);
    const { uri, manifest } = await exporter.createBackup();
    expect(manifest.formatVersion).toBe(5);
    expect(manifest.statistics.annotationCount).toBe(6);

    await saveAnnotations(1, []);
    await db.runAsync("DELETE FROM reader_settings");
    await expect(importer.restoreBackup(uri, restoreOptions)).resolves.toMatchObject({ restoredAnnotationCount: 6, warnings: [] });
    expect(await loadAnnotations(1)).toEqual([pen, ...objects]);
    expect(await loadAnnotationPreferences()).toMatchObject(preferences);

    mockManifest.formatVersion = 4;
    await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/annotation record/i);
    expect(await loadAnnotations(1)).toEqual([pen, ...objects]);
  });

  test("restores version 4 data with its organisation and strokes intact", async () => {
    const { uri } = await exporter.createBackup();
    mockManifest.formatVersion = 4;
    const originalLibrary = structuredClone(mockLibrary);
    await expect(importer.restoreBackup(uri, restoreOptions)).resolves.toMatchObject({
      restoredAnnotationCount: 2, restoredSetlistFolderCount: 5, restoredSetlistFolderMembershipCount: 2, warnings: [],
    });
    await exporter.createBackup();
    expect(mockLibrary).toEqual(originalLibrary);
  });

  test("requires explicit confirmation for v2 and defaults favourites to false", async () => {
    await exporter.createBackup();
    asLegacyBackup(2);
    delete mockManifest.orphanedAnnotationMusicIds;
    const stats = mockManifest.statistics as Record<string, number>;
    delete stats.annotationCount;
    delete stats.annotatedScoreCount;
    delete stats.favouriteScoreCount;
    delete mockLibrary.annotations;
    for (const score of mockLibrary.scores as Record<string, unknown>[]) delete score.isFavourite;

    await expect(importer.restoreBackup("file:///archive", restoreOptions))
      .rejects.toThrow(/confirm/i);
    const confirmLegacyRestore = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(importer.restoreBackup("file:///archive", { ...restoreOptions, confirmLegacyRestore }))
      .resolves.toBeNull();
    expect(await loadAnnotations(1)).toEqual([pen]);
    await expect(importer.restoreBackup("file:///archive", { ...restoreOptions, confirmLegacyRestore }))
      .resolves.toMatchObject({
        restoredAnnotationCount: 0,
        restoredFavouriteScoreCount: 0,
        restoredSetlistFolderCount: 0,
        restoredSetlistFolderMembershipCount: 0,
        warnings: [
          expect.objectContaining({ reason: "legacy-setlist-organisation-unavailable" }),
          expect.objectContaining({ reason: "legacy-annotations-unavailable" }),
        ],
      });
    expect(confirmLegacyRestore.mock.calls).toEqual([[2], [2]]);
    expect(await loadAnnotations(1)).toEqual([]);
    expect(await loadAnnotations(2)).toEqual([]);
  });

  test("restores v3 annotations and favourites while clearing folders and notes", async () => {
    const { uri } = await exporter.createBackup();
    asLegacyBackup(3);

    await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/confirm/i);
    const confirmLegacyRestore = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(importer.restoreBackup(uri, { ...restoreOptions, confirmLegacyRestore })).resolves.toBeNull();
    expect((await repository.createSnapshot()).setlistFolders).toHaveLength(5);

    await expect(importer.restoreBackup(uri, { ...restoreOptions, confirmLegacyRestore })).resolves.toMatchObject({
      restoredAnnotationCount: 2,
      restoredFavouriteScoreCount: 1,
      restoredSetlistFolderCount: 0,
      restoredSetlistFolderMembershipCount: 0,
      warnings: [expect.objectContaining({ reason: "legacy-setlist-organisation-unavailable" })],
    });
    expect(confirmLegacyRestore.mock.calls).toEqual([[3], [3]]);
    const snapshot = await repository.createSnapshot();
    expect(snapshot.setlists[0].notes).toBeNull();
    expect(snapshot.setlistItems[0].notes).toBeNull();
    expect(snapshot.setlistFolders).toEqual([]);
    expect(snapshot.setlistFolderMemberships).toEqual([]);
    expect(await loadAnnotations(1)).toEqual([pen]);
  });

  test("treats an explicit empty annotation collection as intentional", async () => {
    const { uri } = await exporter.createBackup();
    mockLibrary.annotations = [];
    await expect(importer.restoreBackup(uri, restoreOptions))
      .resolves.toMatchObject({ restoredAnnotationCount: 0, warnings: [] });
    expect(await loadAnnotations(1)).toEqual([]);
  });

  test.each([
    ["missing folders", () => { delete mockLibrary.setlistFolders; }],
    ["missing memberships", () => { delete mockLibrary.setlistFolderMemberships; }],
    ["duplicate folder ID", () => { folder(3).id = 1; }],
    ["missing parent", () => { folder(3).parentId = 999; }],
    ["self-parent", () => { folder(3).parentId = 3; }],
    ["circular hierarchy", () => { folder(10).parentId = 3; }],
    ["duplicate root name", () => { folder(10).name = "sHaReD"; }],
    ["duplicate sibling name", () => { folder(4).parentId = 10; }],
    ["missing membership folder", () => { membership().folderId = 999; }],
    ["missing membership setlist", () => { membership().setlistId = 999; }],
    ["duplicate membership", () => { (mockLibrary.setlistFolderMemberships as unknown[]).push(membership()); }],
    ["invalid setlist notes", () => { (mockLibrary.setlists as Record<string, unknown>[])[0].notes = 42; }],
    ["missing entry notes", () => { delete (mockLibrary.setlistItems as Record<string, unknown>[])[0].notes; }],
  ] as const)("rejects %s before staging PDFs or replacing data", async (_defect, corrupt) => {
    const { uri } = await exporter.createBackup();
    const before = await repository.createSnapshot();
    const managedFiles = () => [...mockFiles.keys()].filter((path) => path.startsWith("file:///documents/scores/"));
    const filesBefore = managedFiles();
    corrupt();
    await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/folder|setlist/i);
    expect(await repository.createSnapshot()).toEqual(before);
    expect(managedFiles()).toEqual(filesBefore);
    expect(await loadAnnotations(1)).toEqual([pen]);
  });

  function folder(id: number) {
    return (mockLibrary.setlistFolders as { id: number; name: string; parentId: number | null }[])
      .find((record) => record.id === id)!;
  }

  function membership() {
    return (mockLibrary.setlistFolderMemberships as { folderId: number; setlistId: number }[])[0];
  }

  test("rolls back the schema reset if annotation staging fails", async () => {
    const before = await repository.createSnapshot();
    setCachedCatalogue([]);
    mockNextTransactionFailure = "ariascore-annotations.db";
    await expect(resetDatabase()).rejects.toThrow(/injected commit failure/i);
    expect(await repository.createSnapshot()).toEqual(before);
    expect(await loadAnnotations(1)).toEqual([pen]);
    expect(getCachedCatalogue()).toEqual([]);
    expect(await db.getFirstAsync("PRAGMA foreign_keys")).toEqual({ foreign_keys: 1 });
  });

  test("reset rebuilds the folder schema and clears the catalogue and annotations", async () => {
    setCachedCatalogue([]);
    await expect(resetDatabase()).resolves.toBe(true);
    expect(getCachedCatalogue()).toBeNull();
    expect(await loadAnnotations(1)).toEqual([]);
    expect(await repository.createSnapshot()).toMatchObject({
      scores: [], setlists: [], setlistItems: [], setlistFolders: [], setlistFolderMemberships: [],
    });
    expect(await db.getFirstAsync("PRAGMA foreign_key_check")).toBeNull();
  });

  test.each(["missing collection", "invalid geometry", "unsupported version"])(
    "rejects %s before touching existing data", async (defect) => {
      const { uri } = await exporter.createBackup();
      if (defect === "missing collection") delete mockLibrary.annotations;
      if (defect === "unsupported version") mockManifest.formatVersion = 6;
      if (defect === "invalid geometry") {
        const annotations = mockLibrary.annotations as { annotations: StrokeAnnotation[] }[];
        annotations[0].annotations[0].points[0].x = 3;
      }
      const before = await annotationSnapshot();
      await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/annotation|incompatible/i);
      expect(await annotationSnapshot()).toEqual(before);
      expect(mockFiles.has(oldPdf)).toBe(true);
    }
  );

  test("reports orphans and refuses a replacement if an annotated PDF is missing", async () => {
    await saveAnnotations(99, [pen]);
    const { uri, manifest } = await exporter.createBackup();
    expect(manifest.orphanedAnnotationMusicIds).toEqual([99]);
    expect((mockLibrary.annotations as { musicId: number }[]).map((record) => record.musicId)).toEqual([1, 2]);
    const records = mockLibrary.annotations as { musicId: number; annotations: StrokeAnnotation[]; updatedAt: number }[];
    records.push({ musicId: 98, annotations: [highlighter], updatedAt: 900 });

    delete mockArchivePdfs["1.pdf"];
    await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/annotation records/i);
    expect(await loadAnnotations(1)).toEqual([pen]);
    expect(await loadAnnotations(99)).toEqual([pen]);
    expect(mockFiles.has(oldPdf)).toBe(true);

    mockArchivePdfs["1.pdf"] = "%PDF pen";
    await expect(importer.restoreBackup(uri, restoreOptions)).resolves.toMatchObject({
      warnings: [
        expect.objectContaining({ reason: "orphaned-annotations-omitted", musicId: 99 }),
        expect.objectContaining({ reason: "annotation-record-skipped", musicId: 98 }),
      ],
    });
    expect(await loadAnnotations(98)).toEqual([]);
  });

  test.each(["annotation insert", "library commit"])(
    "preserves both databases and PDFs after a failed %s", async (failure) => {
      const { uri } = await exporter.createBackup();
      await saveAnnotations(1, [highlighter]);
      const before = await annotationSnapshot();
      const libraryBefore = await repository.createSnapshot();
      folder(3).name = "Incoming folder";
      (mockLibrary.setlists as Record<string, unknown>[])[0].notes = "Incoming notes";
      setCachedCatalogue([]);
      const filesBefore = [...mockFiles.keys()].filter((file) => file.includes("/documents/"));
      if (failure === "annotation insert") mockNextWriteFailure = "ariascore-annotations.db";
      if (failure === "library commit") mockNextTransactionFailure = "ariascore.db";

      await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/injected/i);
      expect(await annotationSnapshot()).toEqual(before);
      expect(await repository.getCurrentMusicUris()).toEqual([oldPdf, newPdf]);
      expect(await repository.createSnapshot()).toEqual(libraryBefore);
      expect(getCachedCatalogue()).toEqual([]);
      expect([...mockFiles.keys()].filter((file) => file.includes("/documents/"))).toEqual(filesBefore);
    }
  );

  test("retains the rollback journal when recovery fails and retries it later", async () => {
    const { uri } = await exporter.createBackup();
    await saveAnnotations(1, [highlighter]);
    const before = await annotationSnapshot();
    mockBeforeLibraryCommit = async () => {
      mockNextTransactionFailure = "ariascore-annotations.db";
      throw new Error("Injected library commit failure");
    };

    try {
      await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/recovery is pending/i);
      await expect(loadAnnotations(1)).rejects.toThrow(/unavailable/i);
    } finally {
      mockBeforeLibraryCommit = undefined;
    }
    await recoverAnnotationRestore(db);
    expect(await annotationSnapshot()).toEqual(before);
  });

  test("keeps new annotations when recovery finds the matching library commit token", async () => {
    const { uri } = await exporter.createBackup();
    const expected = await annotationSnapshot();
    await saveAnnotations(1, [highlighter]);
    mockJournalCleanupFailure = true;
    try {
      await expect(importer.restoreBackup(uri, restoreOptions)).resolves.toMatchObject({
        restoredAnnotationCount: 2,
      });
    } finally {
      mockJournalCleanupFailure = false;
    }
    await recoverAnnotationRestore(db);
    expect(await annotationSnapshot()).toEqual(expected.filter((row) => row.musicId !== 99));
    expect(mockFiles.has(oldPdf)).toBe(false);
  });

  test("marks exports with missing PDFs incomplete without disclosing their local paths", async () => {
    mockFiles.delete(oldPdf);
    const { uri, manifest } = await exporter.createBackup();
    expect(manifest.complete).toBe(false);
    expect(manifest.statistics.omittedPdfCount).toBe(1);
    expect(JSON.stringify(manifest.fileIssues)).not.toContain(oldPdf);
    expect((mockLibrary.annotations as { musicId: number }[]).map((row) => row.musicId)).toEqual([1, 2]);
    await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/incomplete/i);
    expect(await loadAnnotations(1)).toEqual([pen]);
  });

  test("includes a queued save and fails the export if annotations cannot be read", async () => {
    let unblock!: () => void;
    mockPendingSave = new Promise<void>((resolve) => { unblock = resolve; });
    const pendingSave = saveAnnotations(1, [pen, highlighter]);
    const backup = exporter.createBackup();
    try {
      await new Promise((resolve) => setImmediate(resolve));
      unblock();
      await pendingSave;
      await expect(backup).resolves.toMatchObject({ manifest: { statistics: { annotationCount: 3 } } });
    } finally {
      unblock();
      mockPendingSave = undefined;
    }
    mockAnnotationReadFailure = true;
    try {
      await expect(exporter.createBackup()).rejects.toThrow(/annotation snapshot/i);
    } finally {
      mockAnnotationReadFailure = false;
    }
  });
});
