import * as SQLite from "expo-sqlite";

import { validateAnnotationRecords, type AnnotationRecord } from "./annotationBackup";

import { orderedVisibleAnnotations } from "./layerOperations";
import { defaultAnnotationLayers, type Annotation, type AnnotationLayer } from "./types";

const DATABASE_NAME = "ariascore-annotations.db";

type AnnotationRow = {
  annotations_json: string;
  layers_json: string | null;
};

let restoreInProgress = false;
let recoveryRequired = false;
let snapshotReaders = 0;

function assertAnnotationsAvailable(): void {
  if (restoreInProgress || recoveryRequired) {
    throw new Error("Annotations are unavailable until backup restoration or recovery finishes.");
  }
}

let databasePromise:
  Promise<SQLite.SQLiteDatabase> | null = null;

// Serializes writes so an older save cannot overwrite
// a newer one when drawing quickly.
const pendingWrites = new Map<
  number,
  Promise<void>
>();

async function getDatabase() {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(
        DATABASE_NAME
      );

      await db.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS document_annotations (
          music_id INTEGER PRIMARY KEY NOT NULL,
          annotations_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);

      const columns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(document_annotations)");
      if (!columns.some(column => column.name === "layers_json")) await db.execAsync("ALTER TABLE document_annotations ADD COLUMN layers_json TEXT");
      const journalColumns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(annotation_restore_previous)");
      if (journalColumns.length && !journalColumns.some(column => column.name === "layers_json")) await db.execAsync("ALTER TABLE annotation_restore_previous ADD COLUMN layers_json TEXT");
      return db;
    })().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }

  return databasePromise;
}

export async function loadAnnotationDocument(
  musicId: number
): Promise<{ annotations: Annotation[]; layers: AnnotationLayer[] }> {
  assertAnnotationsAvailable();
  // Wait for any outstanding write for this score.
  await pendingWrites.get(musicId);
  const db = await getDatabase();
  assertAnnotationsAvailable();

  return readAnnotationDocument(db,musicId);
}

async function readAnnotationDocument(db:SQLite.SQLiteDatabase,musicId:number):Promise<{annotations:Annotation[];layers:AnnotationLayer[]}> {
  const row = await db.getFirstAsync<AnnotationRow>(
    `
      SELECT annotations_json, layers_json
      FROM document_annotations
      WHERE music_id = ?
    `,
    [musicId]
  );

  if (!row) {
    return { annotations: [], layers: defaultAnnotationLayers() };
  }

  const parsed: unknown = JSON.parse(
    row.annotations_json
  );

  if (!Array.isArray(parsed)) {
    throw new Error(
      "Stored annotations have an invalid format."
    );
  }

  const record = validateAnnotationRecords([{ musicId, updatedAt: 0, annotations: parsed, ...(row.layers_json ? { layers: JSON.parse(row.layers_json) } : {}) }])[0];
  return { annotations: record.annotations, layers: record.layers ?? defaultAnnotationLayers() };
}

export async function loadAnnotations(musicId: number): Promise<Annotation[]> {
  return (await loadAnnotationDocument(musicId)).annotations;
}

export async function loadVisibleAnnotations(musicId: number): Promise<Annotation[]> {
  const {annotations, layers} = await loadAnnotationDocument(musicId);
  return orderedVisibleAnnotations(annotations, layers);
}

export async function saveAnnotations(
  musicId: number,
  annotations: Annotation[],
  layers?: AnnotationLayer[]
): Promise<void> {
  assertAnnotationsAvailable();
  // Capture a snapshot, not the mutable state object.
  const json = JSON.stringify(annotations);
  const layersJson = layers === undefined ? null : JSON.stringify(layers);
  if (layers !== undefined) validateAnnotationRecords([{ musicId, updatedAt: 0, annotations, layers }]);

  const previous =
    pendingWrites.get(musicId) ??
    Promise.resolve();

  const write = previous
    .catch(() => {
      // Continue the queue even if an earlier write failed.
    })
    .then(async () => {
      const db = await getDatabase();

      await db.runAsync(
        `
          INSERT INTO document_annotations (
            music_id,
            annotations_json,
            updated_at, layers_json
          )
          VALUES (?, ?, ?, ?)
          ON CONFLICT(music_id)
          DO UPDATE SET
            annotations_json = excluded.annotations_json,
            updated_at = excluded.updated_at,
            layers_json = COALESCE(excluded.layers_json, document_annotations.layers_json)
        `,
        [musicId, json, Date.now(), layersJson]
      );
    });

  pendingWrites.set(musicId, write);

  void write.finally(() => {
    if (pendingWrites.get(musicId) === write) {
      pendingWrites.delete(musicId);
    }
  }).catch(() => {
    // The original promise is still returned to the caller.
  });

  return write;
}



/** Compare-and-replace under the same per-score write queue used by the reader.
 * A stale cloud update must not overwrite a newer local annotation save. */
export async function replaceAnnotationDocumentIfUnchanged(
  musicId:number,
  expected:{annotations:Annotation[];layers:AnnotationLayer[]},
  incoming:{annotations:Annotation[];layers:AnnotationLayer[]},
):Promise<void>{
  assertAnnotationsAvailable();
  const before=JSON.stringify(expected);
  const annotations=JSON.stringify(incoming.annotations);
  const layers=JSON.stringify(incoming.layers);
  validateAnnotationRecords([{musicId,updatedAt:0,annotations:incoming.annotations,layers:incoming.layers}]);
  const previous=pendingWrites.get(musicId)??Promise.resolve();
  const write=previous.catch(()=>{}).then(async()=>{
    assertAnnotationsAvailable();
    const db=await getDatabase();
    await db.withExclusiveTransactionAsync(async tx=>{
      const current=await readAnnotationDocument(tx,musicId);
      // Compare JSON structure with sorted keys to tolerate wire serialization order.
      const normalize=(value:unknown):unknown=>Array.isArray(value)?value.map(normalize):
        value!==null&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalize((value as Record<string,unknown>)[key])])):value;
      if(JSON.stringify(normalize(current))!==JSON.stringify(normalize(JSON.parse(before))))throw new Error("Local annotations changed; retry after reviewing.");
      await tx.runAsync(`INSERT INTO document_annotations(music_id,annotations_json,updated_at,layers_json) VALUES (?,?,?,?)
        ON CONFLICT(music_id) DO UPDATE SET annotations_json=excluded.annotations_json,updated_at=excluded.updated_at,layers_json=excluded.layers_json`,
        musicId,annotations,Date.now(),layers);
    });
  });
  pendingWrites.set(musicId,write);
  void write.finally(()=>{if(pendingWrites.get(musicId)===write)pendingWrites.delete(musicId);}).catch(()=>{});
  return write;
}

export async function snapshotAnnotations<T>(
  readLibrary: () => Promise<T>
): Promise<{ library: T; annotations: AnnotationRecord[] }> {
  assertAnnotationsAvailable();
  snapshotReaders += 1;

  try {
    const [library, queuedWrites] = await Promise.allSettled([
      readLibrary(),
      Promise.all(pendingWrites.values()),
    ]);
    if (library.status === "rejected") throw library.reason;
    if (queuedWrites.status === "rejected") throw queuedWrites.reason;

    const db = await getDatabase();
    await Promise.all(pendingWrites.values());
    const rows = await db.getAllAsync<AnnotationRow & { musicId: number; updatedAt: number }>(
      `SELECT music_id AS musicId, annotations_json, layers_json, updated_at AS updatedAt
       FROM document_annotations ORDER BY music_id`
    );
    const annotations = validateAnnotationRecords(rows.map(({ musicId, updatedAt, annotations_json, layers_json }) => ({
      musicId,
      updatedAt,
      annotations: JSON.parse(annotations_json) as unknown,
      ...(layers_json ? { layers: JSON.parse(layers_json) } : {}),
    })));
    return { library: library.value, annotations };
  } finally {
    snapshotReaders -= 1;
  }
}

export async function recoverAnnotationRestore(libraryDb: SQLite.SQLiteDatabase): Promise<void> {
  // The library marker table is created only by the restore flow.
  const markerTable = await libraryDb.getFirstAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'backup_restore_commit'"
  );
  if (!markerTable) {
    recoveryRequired = false;
    return;
  }

  recoveryRequired = true;
  const db = await getDatabase();
  await resolveAnnotationRestore(db, libraryDb);
  recoveryRequired = false;
}

async function resolveAnnotationRestore(
  db: SQLite.SQLiteDatabase,
  libraryDb: SQLite.SQLiteDatabase
): Promise<void> {
  const journalTable = await db.getFirstAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'annotation_restore_pending'"
  );
  if (!journalTable) return;

  const pending = await db.getFirstAsync<{ token: string }>(
    "SELECT token FROM annotation_restore_pending WHERE id = 1"
  );
  if (!pending) return;

  const committed = await libraryDb.getFirstAsync<{ token: string }>(
    "SELECT token FROM backup_restore_commit WHERE id = 1"
  );

  await db.withExclusiveTransactionAsync(async (transaction) => {
    if (committed?.token !== pending.token) {
      await transaction.execAsync(`
        DELETE FROM document_annotations;
        INSERT INTO document_annotations (music_id, annotations_json, updated_at, layers_json)
          SELECT music_id, annotations_json, updated_at, layers_json FROM annotation_restore_previous;
      `);
    }

    await transaction.execAsync(`
      DELETE FROM annotation_restore_previous;
      DELETE FROM annotation_restore_pending;
    `);
  });
}

/**
 * Stage annotation replacement while the library transaction is still open.
 * The raw previous rows and new rows commit together. The library transaction
 * records the same token so interruption recovery can pick the matching rows.
 */
export async function withAnnotationReplacement(
  libraryDb: SQLite.SQLiteDatabase,
  token: string,
  records: AnnotationRecord[],
  replaceLibrary: (stageAnnotations: () => Promise<void>) => Promise<void>
): Promise<void> {
  const rows = validateAnnotationRecords(records).map((record) => ({
    ...record,
    json: JSON.stringify(record.annotations),
  }));

  if (restoreInProgress || snapshotReaders > 0) {
    throw new Error("Another library snapshot or restoration is in progress.");
  }
  restoreInProgress = true;

  try {
    await Promise.all(pendingWrites.values());
    await libraryDb.execAsync(`
      CREATE TABLE IF NOT EXISTS backup_restore_commit (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        token TEXT NOT NULL
      );
    `);
    await recoverAnnotationRestore(libraryDb);
    const db = await getDatabase();
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS annotation_restore_previous (
        music_id INTEGER PRIMARY KEY NOT NULL,
        annotations_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        layers_json TEXT
      );
      CREATE TABLE IF NOT EXISTS annotation_restore_pending (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        token TEXT NOT NULL
      );
    `);

    try {
      await replaceLibrary(async () => {
        await db.withExclusiveTransactionAsync(async (transaction) => {
          await transaction.runAsync(
            "INSERT INTO annotation_restore_pending (id, token) VALUES (1, ?)", token
          );
          await transaction.execAsync(`
            INSERT INTO annotation_restore_previous (music_id, annotations_json, updated_at, layers_json)
              SELECT music_id, annotations_json, updated_at, layers_json FROM document_annotations;
            DELETE FROM document_annotations;
          `);
          for (const row of rows) {
            await transaction.runAsync(
              "INSERT INTO document_annotations (music_id, annotations_json, updated_at, layers_json) VALUES (?, ?, ?, ?)",
              row.musicId, row.json, row.updatedAt, row.layers ? JSON.stringify(row.layers) : null
            );
          }
        });
      });
    } catch (error) {
      try {
        recoveryRequired = true;
        await recoverAnnotationRestore(libraryDb);
      } catch (recoveryError) {
        console.error("[Backup] Annotation recovery remains pending:", recoveryError);
        throw new Error("Restore failed and annotation recovery is pending. Restart AriaScore to retry recovery.");
      }
      throw error;
    }

    // Both commits succeeded. Retain the journal for startup if cleanup fails.
    await resolveAnnotationRestore(db, libraryDb).catch((error) => {
      console.warn("[Backup] Could not clean up the committed restore journal:", error);
    });
  } finally {
    restoreInProgress = false;
  }
}
