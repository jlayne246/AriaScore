import type { SQLiteDatabase } from "expo-sqlite";

import {
  loadAnnotations,
  recoverAnnotationRestore,
  saveAnnotations,
  snapshotAnnotations,
} from "../../annotations/annotationRepository";
import type { StrokeAnnotation } from "../../annotations/types";
import { BackupExportService } from "../backup.export.service";
import { BackupImportService } from "../backupImportService";
import { BackupRepository } from "../backup.repository";
import { getDatabase, initDB } from "../../../../utils/database";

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
      getAllAsync: async (sql: string) => {
        if (mockAnnotationReadFailure && sql.includes("annotations_json")) {
          throw new Error("Injected annotation read failure");
        }
        return db.prepare(sql).all();
      },
      runAsync: async (sql: string, ...args: (SqlValue | SqlValue[])[]) => {
        if (sql.includes("ON CONFLICT(music_id)")) await mockPendingSave;
        if (mockNextWriteFailure === name && sql.includes("INSERT INTO document_annotations")) {
          mockNextWriteFailure = undefined;
          throw new Error("Injected annotation insert failure");
        }
        return db.prepare(sql).run(...parameters(args));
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
      INSERT INTO setlists (id, name, last_opened_at) VALUES (7, 'Practice', '2026-02-01');
      INSERT INTO music_setlists (id, music_id, setlist_id, position, entry_title, start_page, end_page)
        VALUES (6, 2, 7, 1, 'Excerpt', 2, 4);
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

  test("round-trips pen and highlighter vectors, favourites, timestamps, and library records twice", async () => {
    const { uri, manifest } = await exporter.createBackup();
    const originalLibrary = structuredClone(mockLibrary);
    expect(manifest.statistics).toMatchObject({
      annotationCount: 2, annotatedScoreCount: 2, favouriteScoreCount: 1,
    });
    expect(JSON.stringify(mockLibrary)).not.toContain("file://");
    expect(JSON.stringify(mockManifest)).not.toContain("file://");

    await saveAnnotations(1, []);
    await saveAnnotations(2, []);
    for (const _ of [1, 2]) {
      const result = await importer.restoreBackup(uri, restoreOptions);
      expect(result).toMatchObject({
        restoredAnnotationCount: 2,
        restoredAnnotatedScoreCount: 2,
        restoredFavouriteScoreCount: 1,
        warnings: [],
      });
      expect(await loadAnnotations(1)).toEqual([pen]);
      expect(await loadAnnotations(2)).toEqual([highlighter]);
      await exporter.createBackup();
      expect(mockLibrary).toEqual(originalLibrary);
    }
    expect(mockFiles.has(oldPdf)).toBe(false);
  });

  test("requires explicit confirmation for v2 and defaults favourites to false", async () => {
    await exporter.createBackup();
    mockManifest.formatVersion = 2;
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
        warnings: [expect.objectContaining({ reason: "legacy-annotations-unavailable" })],
      });
    expect(confirmLegacyRestore).toHaveBeenCalledTimes(2);
    expect(await loadAnnotations(1)).toEqual([]);
    expect(await loadAnnotations(2)).toEqual([]);
  });

  test("treats an explicit empty v3 collection as intentional", async () => {
    await saveAnnotations(1, []);
    await saveAnnotations(2, []);
    const { uri } = await exporter.createBackup();
    mockLibrary.annotations = [];
    await saveAnnotations(1, [pen]);
    const confirmLegacyRestore = jest.fn();
    await expect(importer.restoreBackup(uri, { ...restoreOptions, confirmLegacyRestore }))
      .resolves.toMatchObject({ restoredAnnotationCount: 0, warnings: [] });
    expect(confirmLegacyRestore).not.toHaveBeenCalled();
    expect(await loadAnnotations(1)).toEqual([]);
  });

  test.each(["missing collection", "invalid geometry", "unsupported version"])(
    "rejects %s before touching existing data", async (defect) => {
      const { uri } = await exporter.createBackup();
      if (defect === "missing collection") delete mockLibrary.annotations;
      if (defect === "unsupported version") mockManifest.formatVersion = 4;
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
      const filesBefore = [...mockFiles.keys()].filter((file) => file.includes("/documents/"));
      if (failure === "annotation insert") mockNextWriteFailure = "ariascore-annotations.db";
      if (failure === "library commit") mockNextTransactionFailure = "ariascore.db";

      await expect(importer.restoreBackup(uri, restoreOptions)).rejects.toThrow(/injected/i);
      expect(await annotationSnapshot()).toEqual(before);
      expect(await repository.getCurrentMusicUris()).toEqual([oldPdf, newPdf]);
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
