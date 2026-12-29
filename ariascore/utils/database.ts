import { invalidateReminders } from '../src/services/notifications/invalidation';
/** 
 * This module allows the app to access a database that can be queried through a SQLite API
 * @see {@link https://docs.expo.dev/versions/latest/sdk/sqlite/}
*/
import { PRACTICE_SCHEMA, PRACTICE_REPERTOIRE_SCHEMA, PRACTICE_JOURNAL_EVENTS_SCHEMA, migratePracticePriority } from "../src/services/practice/schema";
import * as SQLite from 'expo-sqlite';
//import { Asset } from "expo-asset";
/** 
 * Imports the Expo file system module which allows the app access to a device's local file system
 * @see {@link https://docs.expo.dev/versions/latest/sdk/filesystem/}
 * */ 
import * as FileSystem from "expo-file-system/legacy";

import { randomUUID } from "expo-crypto";
import { recoverAnnotationRestore, withAnnotationReplacement } from "../src/services/annotations/annotationRepository";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createLocalDeletionStore, deleteLocalEntity } from "../src/services/cloud/localDeletion";
import { requireCloudDisconnected } from "../src/services/cloud/connectionGuard";
import * as troubleshooting from "./troubleshooting";

import {
  MusicItem,
  Setlist,
  Label,
  MusicMetadata,
  MusicMetadataWithLabels,
  MusicItemWithAllData,
  SetlistEntry,
} from "../types";

import { migrateDatabaseIfNeeded, DATABASE_NAME } from "./databaseMigration";
import {
  METADATA_IDENTITY_INDEX_MIGRATION,
  METADATA_DUPLICATE_QUERY,
  metadataIdentityParams,
} from "./metadataIdentity";

import {
  filterByCollection,
} from "./library/filters";

import {
  sortLibraryMusic,
} from "./library/sorting";

import {
  DEFAULT_RECENT_SORT,
} from "./library/types";

import {
  clearCachedCatalogue,
  getCatalogueCacheGeneration,
  setCachedCatalogue,
} from "./library/cache";

async function removeEmptyAriaScoreDatabase(): Promise<void> {
  const sqliteDirectory = `${FileSystem.documentDirectory}SQLite/`;
  const databasePath = `${sqliteDirectory}ariascore.db`;

  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    const path = `${databasePath}${suffix}`;
    const info = await FileSystem.getInfoAsync(path);

    if (info.exists) {
      await FileSystem.deleteAsync(path, {
        idempotent: true,
      });
    }
  }

  console.log("[Database] Removed obsolete empty ariascore.db");
}

/**
 * Opens the SQLite database
 * @returns SQLite Database object
 */
let _db: SQLite.SQLiteDatabase | null = null;
let _initPromise: Promise<void> | null = null;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      await migrateDatabaseIfNeeded();

      return SQLite.openDatabaseAsync(DATABASE_NAME);
    })().catch((error) => {
      // Allow a later retry if startup fails.
      databasePromise = null;
      throw error;
    });
  }

  return databasePromise;
}

export const getDatabase = openDatabase;

/**
 * Initialises the SQLite database by creating the necessary tables.
 */
export const initDB = async (): Promise<void> => {
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    const db = await openDatabase();

    try {
      console.log("DB init: enabling foreign keys");
      await db.execAsync(`PRAGMA foreign_keys = ON;`);

      console.log("DB init: creating music table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS music (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          uri TEXT NOT NULL,
          original_filename TEXT NOT NULL,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),
          last_opened_at TEXT,

          is_favourite INTEGER NOT NULL DEFAULT 0
        );
      `);

      console.log("DB init: creating setlists table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS setlists (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          description TEXT,
          notes TEXT,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),
          last_opened_at TEXT
        );
      `);

      console.log("DB init: creating setlist_folders table");

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS setlist_folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,

          name TEXT NOT NULL
            CHECK (length(trim(name)) > 0),

          parent_id INTEGER,

          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),

          FOREIGN KEY (parent_id)
            REFERENCES setlist_folders(id)
            ON DELETE SET NULL,

          CHECK (parent_id IS NULL OR parent_id != id)
        );
      `);

      console.log(
        "DB init: creating setlist_folder_memberships table"
      );

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS setlist_folder_memberships (
          folder_id INTEGER NOT NULL,
          setlist_id INTEGER NOT NULL,

          PRIMARY KEY (folder_id, setlist_id),

          FOREIGN KEY (folder_id)
            REFERENCES setlist_folders(id)
            ON DELETE CASCADE,

          FOREIGN KEY (setlist_id)
            REFERENCES setlists(id)
            ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS
          idx_setlist_folder_memberships_setlist_id
        ON setlist_folder_memberships(setlist_id);

        CREATE INDEX IF NOT EXISTS
          idx_setlist_folders_parent_id
        ON setlist_folders(parent_id);

        CREATE UNIQUE INDEX IF NOT EXISTS
          idx_setlist_folders_root_name
        ON setlist_folders(name COLLATE NOCASE)
        WHERE parent_id IS NULL;

        CREATE UNIQUE INDEX IF NOT EXISTS
          idx_setlist_folders_sibling_name
        ON setlist_folders(
          parent_id,
          name COLLATE NOCASE
        )
        WHERE parent_id IS NOT NULL;
      `);

      console.log("DB init: creating music_setlists table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS music_setlists (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          music_id INTEGER NOT NULL,
          setlist_id INTEGER NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          entry_title TEXT,
          notes TEXT,
          start_page INTEGER,
          end_page INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),

          FOREIGN KEY (music_id)
            REFERENCES music(id)
            ON DELETE CASCADE,

          FOREIGN KEY (setlist_id)
            REFERENCES setlists(id)
            ON DELETE CASCADE
        );
      `);

      await migrateMusicSetlists(db);
      await ensureColumn(db, "music_setlists", "section_name",
        "ALTER TABLE music_setlists ADD COLUMN section_name TEXT;");


      await ensureColumn(
        db,
        "music",
        "is_favourite",
        `
          ALTER TABLE music
          ADD COLUMN is_favourite
          INTEGER NOT NULL DEFAULT 0;
        `
      );

      await ensureColumn(
        db,
        "music_setlists",
        "entry_title",
        `
          ALTER TABLE music_setlists
          ADD COLUMN entry_title TEXT;
        `
      );

      await ensureColumn(
        db,
        "music_setlists",
        "start_page",
        `
          ALTER TABLE music_setlists
          ADD COLUMN start_page INTEGER;
        `
      );

      await ensureColumn(
        db,
        "music_setlists",
        "end_page",
        `
          ALTER TABLE music_setlists
          ADD COLUMN end_page INTEGER;
        `
      );

      await ensureColumn(
        db,
        "setlists",
        "notes",
        `
          ALTER TABLE setlists
          ADD COLUMN notes TEXT;
        `
      );

      await ensureColumn(
        db,
        "music_setlists",
        "notes",
        `
          ALTER TABLE music_setlists
          ADD COLUMN notes TEXT;
        `
      );

      console.log("DB init: creating setlist_progress table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS setlist_progress (
          setlist_id INTEGER PRIMARY KEY,
          setlist_entry_id INTEGER NOT NULL,
          page_number INTEGER DEFAULT 1,
          updated_at TEXT DEFAULT (datetime('now')),

          FOREIGN KEY (setlist_id)
            REFERENCES setlists(id)
            ON DELETE CASCADE,

          FOREIGN KEY (setlist_entry_id)
            REFERENCES music_setlists(id)
            ON DELETE CASCADE
        );
      `);

      await migrateSetlistProgress(db);

      console.log("DB init: creating music_metadata table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS music_metadata (
          id INTEGER PRIMARY KEY,
          title TEXT NOT NULL,
          document_type TEXT DEFAULT 'Single Work',
          composer TEXT,
          arranger TEXT,
          editor TEXT,
          publisher TEXT,
          genre TEXT,
          key_signature TEXT,
          time_signature TEXT,
          page_count INTEGER,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (id) REFERENCES music (id) ON DELETE CASCADE
        );
      `);

      console.log("DB init: creating labels table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS labels (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          colour TEXT
        );
      `);

      console.log("DB init: creating music_labels table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS music_labels (
          music_id INTEGER,
          label_id INTEGER,
          PRIMARY KEY (music_id, label_id),
          FOREIGN KEY (music_id) REFERENCES music (id) ON DELETE CASCADE,
          FOREIGN KEY (label_id) REFERENCES labels (id) ON DELETE CASCADE
        );
      `);

      console.log("DB init: creating music_bookmarks table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS music_bookmarks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          music_id INTEGER NOT NULL,
          page_number INTEGER NOT NULL,
          label TEXT,
          created_at TEXT NOT NULL,

          FOREIGN KEY (music_id)
            REFERENCES music(id)
            ON DELETE CASCADE
        );
      `);

      console.log("DB init: creating reader_settings table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS reader_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
      `);

      console.log("DB init: creating setlist_settings table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS setlist_settings (
          setlist_id INTEGER,
          key TEXT,
          value TEXT,

          PRIMARY KEY(setlist_id, key),

          FOREIGN KEY(setlist_id)
              REFERENCES setlists(id)
              ON DELETE CASCADE
        );
      `);

      console.log("DB init: creating music_settings table");
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS music_settings (
          music_id INTEGER,
          key TEXT,
          value TEXT,

          PRIMARY KEY(music_id, key),

          FOREIGN KEY(music_id)
              REFERENCES music(id)
              ON DELETE CASCADE
        );
      `);

      await ensureColumn(
        db,
        "music_metadata",
        "document_type",
        `
        ALTER TABLE music_metadata
        ADD COLUMN document_type TEXT DEFAULT 'Single Work';
        `
      );

      await ensureColumn(
        db,
        "music_metadata",
        "editor",
        `
        ALTER TABLE music_metadata
        ADD COLUMN editor TEXT DEFAULT '';
        `
      );

      await ensureColumn(
        db,
        "music_metadata",
        "publisher",
        `
        ALTER TABLE music_metadata
        ADD COLUMN publisher TEXT DEFAULT '';
        `
      );

      await ensureColumn(
        db,
        "music_metadata",
        "arranger",
        `
        ALTER TABLE music_metadata
        ADD COLUMN arranger TEXT DEFAULT '';
        `
      );

      // Create the arrangement-aware index before dropping the legacy one,
      // in a transaction so an interrupted migration cannot lose protection.
      await db.withTransactionAsync(async () => {
        await db.execAsync(METADATA_IDENTITY_INDEX_MIGRATION);
      });

      await ensureColumn(
        db,
        "music",
        "original_filename",
        `
        ALTER TABLE music
        ADD COLUMN original_filename TEXT;
        `
      );

      await ensureColumn(
        db,
        "setlists",
        "last_opened_at",
        `
        ALTER TABLE setlists
        ADD COLUMN last_opened_at TEXT;
        `
      );

      // await db.runAsync(`
      //   UPDATE music
      //   SET original_filename = substr(uri, length(rtrim(uri, replace(uri, '/', ''))) + 1)
      //   WHERE original_filename IS NULL
      //     OR trim(original_filename) = '';
      // `);

      // await ensureColumn(
      //   "music_setlists",
      //   "description",
      //   `
      //   ALTER TABLE music_metadata
      //   ADD COLUMN description TEXT DEFAULT '';
      //   `
      // );

      // await ensureColumn(
      //   "music_setlists",
      //   "created_at",
      //   `
      //   ALTER TABLE music_metadata
      //   ADD COLUMN created_at TEXT DEFAULT (datetime('now'));
      //   `
      // );

      await ensureColumn(
        db,
        "music",
        "updated_at",
        `
        ALTER TABLE music
        ADD COLUMN updated_at TEXT;
        `
      );

      await db.execAsync(PRACTICE_SCHEMA);
      await db.execAsync(PRACTICE_REPERTOIRE_SCHEMA);
      await migratePracticePriority(db);
      await db.execAsync(PRACTICE_JOURNAL_EVENTS_SCHEMA);
      await ensureColumn(db, "music_events", "start_time", "ALTER TABLE music_events ADD COLUMN start_time TEXT;");
      await ensureColumn(db, "music_events", "end_time", "ALTER TABLE music_events ADD COLUMN end_time TEXT;");
      await ensureColumn(db, "music_events", "series_id", "ALTER TABLE music_events ADD COLUMN series_id TEXT;");
      await ensureColumn(db, "music_events", "reminder_minutes", "ALTER TABLE music_events ADD COLUMN reminder_minutes INTEGER;");
      await ensureColumn(db, "music_events", "setlist_id", "ALTER TABLE music_events ADD COLUMN setlist_id INTEGER REFERENCES setlists(id) ON DELETE SET NULL;");
      await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_events_series ON music_events(series_id,day);
        CREATE INDEX IF NOT EXISTS idx_events_setlist ON music_events(setlist_id);
        UPDATE music_events SET setlist_id=(SELECT setlist_id FROM practice_repertoires r WHERE r.id=music_events.repertoire_id AND r.kind='linked')
          WHERE setlist_id IS NULL AND EXISTS(SELECT 1 FROM practice_repertoires r WHERE r.id=music_events.repertoire_id AND r.kind='linked');
        CREATE TRIGGER IF NOT EXISTS event_setlist_deleted BEFORE DELETE ON setlists BEGIN
          UPDATE music_events SET setlist_id=NULL WHERE setlist_id=OLD.id;
        END;`);
      // Recover interrupted timers from their last durable checkpoint.
      await db.runAsync("UPDATE practice_sessions SET status='paused' WHERE status='running'");
      await createLocalDeletionStore(db);
      await recoverAnnotationRestore(db);

      console.log("Database initialized");
    } catch (error) {
      _initPromise = null;
      console.error("Database startup failed:", error);
      throw error;
    }
  })();

  return _initPromise;
};

async function ensureColumn(
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string,
  addColumnSql: string
) {
  // const db = await openDatabase();

  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${tableName});`
  );

  const exists = columns.some((column) => column.name === columnName);

  if (!exists) {
    await db.execAsync(addColumnSql);
  }
}

const hasColumn = async (
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string
): Promise<boolean> => {
  const columns = await db.getAllAsync<{
    name: string;
  }>(
    `PRAGMA table_info(${tableName});`
  );

  return columns.some(
    (column) => column.name === columnName
  );
};

const migrateMusicSetlists = async (
  db: SQLite.SQLiteDatabase
): Promise<void> => {
  const hasId = await hasColumn(
    db,
    "music_setlists",
    "id"
  );

  // New schema is already installed.
  if (hasId) {
    return;
  }

  console.log(
    "DB migration: migrating music_setlists to entry-based schema"
  );

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      CREATE TABLE music_setlists_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        music_id INTEGER NOT NULL,
        setlist_id INTEGER NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        entry_title TEXT,
        start_page INTEGER,
        end_page INTEGER,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),

        FOREIGN KEY (music_id)
          REFERENCES music(id)
          ON DELETE CASCADE,

        FOREIGN KEY (setlist_id)
          REFERENCES setlists(id)
          ON DELETE CASCADE
      );
    `);

    await db.execAsync(`
      INSERT INTO music_setlists_new (
        music_id,
        setlist_id,
        position,
        entry_title,
        start_page,
        end_page,
        created_at,
        updated_at
      )
      SELECT
        music_id,
        setlist_id,
        position,
        NULL,
        NULL,
        NULL,
        created_at,
        updated_at
      FROM music_setlists;
    `);

    await db.execAsync(`
      DROP TABLE music_setlists;
    `);

    await db.execAsync(`
      ALTER TABLE music_setlists_new
      RENAME TO music_setlists;
    `);
  });

  console.log(
    "DB migration: music_setlists migration complete"
  );
};

const migrateSetlistProgress = async (
  db: SQLite.SQLiteDatabase
): Promise<void> => {
  const hasEntryId = await hasColumn(
    db,
    "setlist_progress",
    "setlist_entry_id"
  );

  if (hasEntryId) {
    return;
  }

  console.log(
    "DB migration: migrating setlist_progress to entry-based schema"
  );

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      CREATE TABLE setlist_progress_new (
        setlist_id INTEGER PRIMARY KEY,
        setlist_entry_id INTEGER NOT NULL,
        page_number INTEGER DEFAULT 1,
        updated_at TEXT DEFAULT (datetime('now')),

        FOREIGN KEY (setlist_id)
          REFERENCES setlists(id)
          ON DELETE CASCADE,

        FOREIGN KEY (setlist_entry_id)
          REFERENCES music_setlists(id)
          ON DELETE CASCADE
      );
    `);

    await db.execAsync(`
      INSERT INTO setlist_progress_new (
        setlist_id,
        setlist_entry_id,
        page_number,
        updated_at
      )
      SELECT
        sp.setlist_id,
        ms.id,
        sp.page_number,
        sp.updated_at
      FROM setlist_progress sp
      INNER JOIN music_setlists ms
        ON ms.setlist_id = sp.setlist_id
        AND ms.music_id = sp.music_id;
    `);

    await db.execAsync(`
      DROP TABLE setlist_progress;
    `);

    await db.execAsync(`
      ALTER TABLE setlist_progress_new
      RENAME TO setlist_progress;
    `);
  });

  console.log(
    "DB migration: setlist_progress migration complete"
  );
};

export const getRecentlyOpenedMusic = async (
  limit: number = 10
): Promise<MusicItemWithAllData[]> => {
  const allMusic = await getMusicWithAllData();

  const recentMusic = filterByCollection(
    allMusic,
    "recent"
  );

  return sortLibraryMusic(
    recentMusic,
    DEFAULT_RECENT_SORT
  ).slice(0, limit);
};

export const markMusicAsOpened = async (musicId: number): Promise<void> => {
  const db = await openDatabase();

  await db.runAsync(
    `
    UPDATE music
    SET last_opened_at = ?
    WHERE id = ?
    `,
    [new Date().toISOString(), musicId]
  );
};


export const setMusicFavourite = async (
  musicId: number,
  isFavourite: boolean
): Promise<void> => {
  const db = await openDatabase();

  const result = await db.runAsync(
    `
      UPDATE music
      SET is_favourite = ?
      WHERE id = ?
    `,
    [
      isFavourite ? 1 : 0,
      musicId,
    ]
  );

  if (result.changes === 0) {
    throw new Error(
      "Music item not found."
    );
  }
};


export const isMusicFavourite = async (
  musicId: number
): Promise<boolean> => {
  const db = await openDatabase();

  const result = await db.getFirstAsync<{
    is_favourite: number;
  }>(
    `
      SELECT is_favourite
      FROM music
      WHERE id = ?
    `,
    [musicId]
  );

  return result?.is_favourite === 1;
};


export const getFavouriteMusic = async (
  limit?: number
): Promise<MusicItemWithAllData[]> => {
  const allMusic =
    await getMusicWithAllData();

  const favourites = allMusic
    .filter(
      (item) => item.is_favourite === 1
    )
    .sort((a, b) => {
      const titleA =
        a.metadata?.title || a.title;

      const titleB =
        b.metadata?.title || b.title;

      return titleA.localeCompare(titleB);
    });

  return limit === undefined
    ? favourites
    : favourites.slice(0, limit);
};


export const toggleMusicFavourite = async (
  musicId: number
): Promise<boolean> => {
  const db = await openDatabase();

  const result = await db.getFirstAsync<{
    is_favourite: number;
  }>(
    `
      UPDATE music
      SET is_favourite =
        CASE
          WHEN is_favourite = 1 THEN 0
          ELSE 1
        END
      WHERE id = ?
      RETURNING is_favourite
    `,
    [musicId]
  );

  if (!result) {
    throw new Error(
      "Music item not found."
    );
  }

  return result.is_favourite === 1;
};

/**
 * Inserts a new music item into the database
 * @param title - The title of the music item
 * @param uri - The uri / path of the music item
 * @param setlistNames - The setlist names selected for the music item
 * @returns musicId - The id of the music item inserted
 */
export const insertMusic = async (
  title: string,
  uri: string,
  originalFileName: string,
  setlistNames: string[],
  created_at: string
) : Promise<number> => {
    const db = await openDatabase();
    const created = created_at || null;

    try {
        // Begins transaction to ensure atomicity
        await db.execAsync('BEGIN TRANSACTION');

        // Checks to see if a title is undefined
        if (!title || typeof title == 'undefined') {
            throw new Error("No title given");
        }

        // Insert the music item
        const musicResult = await db.runAsync(
            'INSERT INTO music (title, uri, original_filename, created_at) VALUES (?, ?, ?, ?)', [title, uri, originalFileName, created]
        );

        const musicId = musicResult.lastInsertRowId;

        // Process each setlist
        for (const setlistName of setlistNames) {
            // Insert setlist if it doesn't exist
            await db.runAsync(
                'INSERT OR IGNORE INTO setlists (name) VALUES (?)', [setlistName]
            );

            // Get the setlist ID
            const setlist = await db.getFirstAsync<Setlist>(
                'SELECT id FROM setlists WHERE name = ?', [setlistName]
            );

            // Checks to see if a setlist id was returned, otherwise, an error is thrown
            if (!setlist || typeof setlist.id == 'undefined') {
                throw new Error(`Setlist "${setlistName}" not found after insertion`)
            }

            const position = await getNextSetlistPosition(db, setlist.id);

            // Create the relationship between the music item and the setlist(s)
            await db.runAsync(
                'INSERT INTO music_setlists (music_id, setlist_id, position) VALUES (?, ?, ?)', [musicId, setlist.id, position]
            );
        }

        // Commit the transaction
        await db.execAsync('COMMIT');

        return musicId;
    } catch (error) {
        // Rollback on error
        await db.execAsync('ROLLBACK');
        throw error;
    }
};

export const metadataExists = async (
  title: string,
  composer?: string,
  arranger?: string,
  excludeMusicId?: number
): Promise<boolean> => {
  const db = await openDatabase();

  const existing = await db.getFirstAsync<{ id: number }>(
    METADATA_DUPLICATE_QUERY,
    metadataIdentityParams(title, composer, arranger, excludeMusicId)
  );

  return !!existing;
};

export const musicExistsByUri = async (
  uri: string,
  excludeMusicId?: number
): Promise<boolean> => {
  const db = await openDatabase();

  const existing = await db.getFirstAsync<{ id: number }>(
    `
    SELECT id
    FROM music
    WHERE uri = ?
      AND (? IS NULL OR id != ?)
    LIMIT 1
    `,
    [
      uri,
      excludeMusicId ?? null,
      excludeMusicId ?? null
    ]
  );

  return !!existing;
};

export const updateMusic = async (
  id: number,
  title: string,
  uri: string,
  updated_at: string
): Promise<void> => {
  const db = await openDatabase();

  const updated =
    updated_at ||
    new Date().toISOString();

  const existing =
    await db.getFirstAsync<{
      id: number;
    }>(
      `
      SELECT id
      FROM music
      WHERE id = ?
      `,
      [id]
    );

  if (!existing) {
    throw new Error(
      `Music item with id ${id} does not exist`
    );
  }

  await db.runAsync(
    `
    UPDATE music
    SET
      title = ?,
      uri = ?,
      updated_at = ?
    WHERE id = ?
    `,
    [
      title,
      uri,
      updated,
      id,
    ]
  );
};
  

/**
 * Gets all music with their setlists
 * @returns Array of music items with their setlists
 */

export const getAllMusicWithSetlists =
  async (): Promise<
    Array<
      MusicItem & {
        setlists: string[];
      }
    >
  > => {
    const db = await openDatabase();

    const musicItems =
      await db.getAllAsync<MusicItem>(
        "SELECT * FROM music"
      );

    if (musicItems.length === 0) {
      return [];
    }

    const setlistRows =
      await db.getAllAsync<{
        music_id: number;
        name: string;
      }>(`
        SELECT DISTINCT
          ms.music_id,
          s.name
        FROM music_setlists ms
        INNER JOIN setlists s
          ON s.id = ms.setlist_id
      `);

    const setlistsByMusicId =
      new Map<number, string[]>();

    for (const row of setlistRows) {
      const setlists =
        setlistsByMusicId.get(
          row.music_id
        ) ?? [];

      setlists.push(row.name);

      setlistsByMusicId.set(
        row.music_id,
        setlists
      );
    }

    return musicItems.map(music => {
      if (music.id == null) {
        throw new Error(
          "Unable to retrieve music item"
        );
      }

      return {
        ...music,

        setlists:
          setlistsByMusicId.get(
            music.id
          ) ?? [],
      };
    });
  };


/**
 * Get music items that belong to all of the specified setlists
 * @param setlistNames - Array of setlist names to filter by
 * @returns Array of music items that belong to all specified setlists
 */
export const getMusicByMultipleSetlists = async (setlistNames: string[]) : Promise<MusicItem[]> => {
    // If the setlistNames param is empty, return an empty array
    if (setlistNames.length === 0) {
        return [];
    }

    const db = await openDatabase();

    // Create placeholders for the query
    const placeholders = setlistNames.map(() => '?').join(',');

    // Query for all music items that match the specified setlists, setlisted by setlistName
    const result = await db.getAllAsync<MusicItem>(
        `SELECT m.*
        FROM music m
        JOIN music_setlists mg ON m.id = mg.music_id
        JOIN setlists g ON mg.setlist_id = g.id
        WHERE g.name IN (${placeholders})
        GROUP BY m.id
        HAVING COUNT(DISTINCT g.name) = ?`, 
        [...setlistNames, setlistNames.length]
    );

    return result;
} 

/**
 * Delete a music item by ID
 * @param id - ID of the music item to delete
 */
export const deleteMusic = async (
  id: number
): Promise<void> => {
  const db = await openDatabase();

  const row=await db.getFirstAsync<{uri:string}>("SELECT uri FROM music WHERE id=?",id);
  await deleteLocalEntity(db, "score", id);
  clearCachedCatalogue();
  // Only delete an unreferenced, app-managed PDF; external originals are never touched.
  const dir=FileSystem.documentDirectory ? FileSystem.documentDirectory+"scores/" : null;
  if(row&&dir&&row.uri.startsWith(dir)&&/^[^/\\]+\.pdf$/i.test(row.uri.slice(dir.length))){
    try{
      if(!await db.getFirstAsync("SELECT 1 FROM music WHERE uri=? LIMIT 1",row.uri))
        await FileSystem.deleteAsync(row.uri,{idempotent:true});
    }catch(error){console.warn("Managed PDF cleanup failed",error);}
  }
};

/**
 * Creates a setlist entry for a music item using the setlist name.
 *
 * Creates the setlist if it does not already exist.
 *
 * @param musicId - ID of the underlying music item
 * @param setlistName - Name of the target setlist
 * @param startPage - Optional first physical page of the excerpt
 * @param endPage - Optional last physical page of the excerpt
 * @returns ID of the newly created setlist entry
 */
export const addSetlistEntryByName = async (
  musicId: number,
  setlistName: string,
  entryTitle: string | null = null,
  startPage: number | null = null,
  endPage: number | null = null
): Promise<number> => {
  const db = await openDatabase();

  await db.runAsync(
    `
    INSERT OR IGNORE INTO setlists (name)
    VALUES (?)
    `,
    [setlistName]
  );

  const setlist = await db.getFirstAsync<Setlist>(
    `
    SELECT *
    FROM setlists
    WHERE name = ?
    `,
    [setlistName]
  );

  if (!setlist?.id) {
    throw new Error(
      `Setlist "${setlistName}" not found after insertion`
    );
  }

  return addSetlistEntry(
    musicId,
    setlist.id,
    entryTitle,
    startPage,
    endPage
  );
};

const getNextSetlistPosition = async (
    db: SQLite.SQLiteDatabase,
    setlistId: number
): Promise<number> => {
    const row = await db.getFirstAsync<{ position: number }>(
        `
        SELECT COALESCE(MAX(position), 0) + 1 AS position
        FROM music_setlists
        WHERE setlist_id = ?
        `,
        [setlistId]
    );

    return row?.position ?? 1;
};

// export const setMusicSetlists = async (
//   musicId: number,
//   setlistNames: string[]
// ): Promise<void> => {
//   const db = await openDatabase();

//   try {
//     await db.execAsync("BEGIN TRANSACTION");

//     const cleanedSetlistNames = setlistNames
//       .map((name) => name.trim())
//       .filter((name) => name !== "");

//     for (const setlistName of cleanedSetlistNames) {
//       await db.runAsync(
//         "INSERT OR IGNORE INTO setlists (name) VALUES (?)",
//         [setlistName]
//       );
//     }

//     const selectedSetlists: Array<{ id: number }> = [];

//     for (const setlistName of cleanedSetlistNames) {
//       const setlist = await db.getFirstAsync<{ id: number }>(
//         "SELECT id FROM setlists WHERE name = ?",
//         [setlistName]
//       );

//       if (!setlist?.id) {
//         throw new Error(`Setlist "${setlistName}" not found after insertion`);
//       }

//       selectedSetlists.push(setlist);
//     }

//     const selectedSetlistIds = selectedSetlists.map((setlist) => setlist.id);

//     const existingRows = await db.getAllAsync<{ setlist_id: number }>(
//       `
//       SELECT setlist_id
//       FROM music_setlists
//       WHERE music_id = ?
//       `,
//       [musicId]
//     );

//     const existingSetlistIds = new Set(
//       existingRows.map((row) => row.setlist_id)
//     );

//     if (selectedSetlistIds.length === 0) {
//       await db.runAsync(
//         "DELETE FROM music_setlists WHERE music_id = ?",
//         [musicId]
//       );
//     } else {
//       const placeholders = selectedSetlistIds.map(() => "?").join(",");

//       await db.runAsync(
//         `
//         DELETE FROM music_setlists
//         WHERE music_id = ?
//           AND setlist_id NOT IN (${placeholders})
//         `,
//         [musicId, ...selectedSetlistIds]
//       );
//     }

//     for (const setlistId of selectedSetlistIds) {
//       if (existingSetlistIds.has(setlistId)) {
//         continue;
//       }

//       const position = await getNextSetlistPosition(db, setlistId);

//       await db.runAsync(
//         `
//         INSERT INTO music_setlists (
//           music_id,
//           setlist_id,
//           position
//         )
//         VALUES (?, ?, ?)
//         `,
//         [musicId, setlistId, position]
//       );
//     }

//     await db.execAsync("COMMIT");
//   } catch (error) {
//     await db.execAsync("ROLLBACK");
//     console.error("Failed to set music setlists:", error);
//     throw error;
//   }
// };

export const getSetlistEntriesForMusicInSetlist = async (
  musicId: number,
  setlistId: number
): Promise<SetlistEntry[]> => {
  const db = await openDatabase();

  return db.getAllAsync<SetlistEntry>(
    `
    SELECT
      id,
      music_id,
      setlist_id,
      position,
      entry_title,
      notes,
      start_page,
      end_page
    FROM music_setlists
    WHERE music_id = ?
      AND setlist_id = ?
    ORDER BY position ASC
    `,
    [musicId, setlistId]
  );
};
  
export const removeAllMusicEntriesFromSetlist = async (
  musicId: number,
  setlistId: number
): Promise<void> => {
  const db = await openDatabase();

  await db.runAsync(
    `
    DELETE FROM music_setlists
    WHERE music_id = ?
      AND setlist_id = ?
    `,
    [musicId, setlistId]
  );
};

/**
 * Drops specified tables from the database
 * @param tableNames - Array of table names to drop
 * @returns Promise that resolves when all tables are dropped
 */

const ALL_APP_TABLES = [
  "music_events",
  "practice_routine_items",
  "practice_routines",
  "practice_activity_logs",
  "practice_repertoire_members",
  "practice_repertoires",
  "practice_targets",
  "practice_sessions",
  "cloud_local_deletions",
  "setlist_folder_memberships",
  "setlist_folders",
  "music_labels",
  "music_bookmarks",
  "music_settings",
  "music_setlists",
  "setlist_progress",
  "setlist_settings",
  "reader_settings",
  "music_metadata",
  "labels",
  "setlists",
  "music",
] as const;

export const dropTables = async (
  tableNames: readonly string[] = ALL_APP_TABLES
): Promise<boolean> => {
  return dropDatabaseTables(await openDatabase(), tableNames);
};

async function dropDatabaseTables(
  db: SQLite.SQLiteDatabase,
  tableNames: readonly string[],
  beforeCommit?: () => Promise<void>
): Promise<boolean> {
  try {
    await db.execAsync("PRAGMA foreign_keys = OFF;");
    await db.execAsync("BEGIN TRANSACTION;");

    if (tableNames.includes("practice_targets")) await db.execAsync("DROP TRIGGER IF EXISTS routine_target_deleted; DROP TRIGGER IF EXISTS routine_deleted; DROP TRIGGER IF EXISTS event_repertoire_deleted; DROP TRIGGER IF EXISTS practice_music_deleted; DROP TRIGGER IF EXISTS practice_target_deleted; DROP TRIGGER IF EXISTS practice_repertoire_target_deleted; DROP TRIGGER IF EXISTS practice_setlist_deleted;");
    for (const tableName of tableNames) {
      await db.execAsync(
        `DROP TABLE IF EXISTS "${tableName}";`
      );
    }

    await db.execAsync(`
      DROP INDEX IF EXISTS idx_music_metadata_title_composer;
      DROP INDEX IF EXISTS idx_music_metadata_title_composer_arranger;
    `);

    await beforeCommit?.();
    await db.execAsync("COMMIT;");
    clearCachedCatalogue();
    await db.execAsync("PRAGMA foreign_keys = ON;");

    return true;
  } catch (error) {
    await db.execAsync("ROLLBACK;").catch(() => undefined);
    await db
      .execAsync("PRAGMA foreign_keys = ON;")
      .catch(() => undefined);

    throw error;
  }
}

/**
 * Reset the database by dropping app tables and reinitializing the schema.
 */
export const resetDatabase = async () => {
  await requireCloudDisconnected();
  await _initPromise;
  const db = await openDatabase();
  const token = randomUUID();
  let schemaDropped = false;

  try {
    await withAnnotationReplacement(db, token, [], async (stageAnnotations) => {
      await dropDatabaseTables(db, ALL_APP_TABLES, async () => {
        // Keep the commit marker so startup can resolve an interrupted reset.
        await db.runAsync(
          `INSERT INTO backup_restore_commit (id, token) VALUES (1, ?)
           ON CONFLICT(id) DO UPDATE SET token = excluded.token`,
          token
        );
        await stageAnnotations();
      });
      schemaDropped = true;
    });
  } finally {
    if (schemaDropped) _initPromise = null;
  }

  await initDB();
  await invalidateReminders();
  console.log("Database has been reset successfully");
  return true;
};

/**
 * Saves or updates metadata for a music item
 * @param musicId - The ID of the music item
 * @param metadata - The metadata object (without id field)
 * @returns Promise<void>
 */
export const saveMusicMetadata = async (
    musicId: number, 
    metadata: Omit<MusicMetadata, 'id'>
): Promise<void> => {
    const db = await openDatabase();

    try {
        await db.execAsync('BEGIN TRANSACTION');

        // Only replace metadata for this score ID. A conflicting arrangement
        // must never silently remove another score's metadata.
        await db.runAsync(`
            INSERT INTO music_metadata (
                id, title, document_type, composer, arranger, editor, publisher, genre, key_signature, 
                time_signature, page_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                document_type = excluded.document_type,
                composer = excluded.composer,
                arranger = excluded.arranger,
                editor = excluded.editor,
                publisher = excluded.publisher,
                genre = excluded.genre,
                key_signature = excluded.key_signature,
                time_signature = excluded.time_signature,
                page_count = excluded.page_count,
                created_at = excluded.created_at
        `, [
            musicId,
            metadata.title,
            metadata.document_type,
            metadata.composer ?? "",
            metadata.arranger ?? "",
            metadata.editor ?? "",
            metadata.publisher ?? "",
            metadata.genre ?? "",
            metadata.key_signature ?? "",
            metadata.time_signature ?? "",
            metadata.page_count ?? 0,
            metadata.created_at ?? new Date().toISOString()
        ]);

        // Keep the base title and metadata title consistent for readers, setlists,
        // backups and cloud sync. The rename commits with the metadata edit.
        await db.runAsync(
            "UPDATE music SET title = ?, updated_at = ? WHERE id = ?",
            [metadata.title, metadata.updated_at ?? new Date().toISOString(), musicId]
        );

        await db.execAsync('COMMIT');
        clearCachedCatalogue();
        console.log(`Metadata saved for music ID: ${musicId}`);
    } catch (error) {
        await db.execAsync('ROLLBACK');
        console.error("Failed to save music metadata:", error);
        throw error;
    }
};

/**
 * Creates a new label or returns existing one
 * @param name - Label name
 * @param colour - Optional color for the label
 * @returns Promise<number> - The label ID
 */
export const createOrGetLabel = async (name: string, colour?: string): Promise<number> => {
    const db = await openDatabase();

    try {
        // Try to get existing label
        const existing = await db.getFirstAsync<{ id: number }>(
            'SELECT id FROM labels WHERE name = ?', [name]
        );

        if (existing) {
            return existing.id;
        }

        // Create new label
        const result = await db.runAsync(
            'INSERT INTO labels (name, colour) VALUES (?, ?)', 
            [name, colour || null]
        );

        return result.lastInsertRowId;
    } catch (error) {
        console.error("Failed to create or get label:", error);
        throw error;
    }
};

/**
 * Assigns labels to a music item
 * @param musicId - The ID of the music item
 * @param labelNames - Array of label names to assign
 * @returns Promise<void>
 */
export const assignLabelsToMusic = async (
    musicId: number, 
    labelNames: string[]
): Promise<void> => {
    console.log("Assigning - Stage 1: ", labelNames);

    // if (labelNames.length === 0) return;

    const db = await openDatabase();

    try {
        await db.execAsync('BEGIN TRANSACTION');

        // Remove existing labels for this music item
        await db.runAsync('DELETE FROM music_labels WHERE music_id = ?', [musicId]);

        console.log("Assigning - Stage 2 : ", labelNames);

        // Add new labels
        for (const labelName of labelNames) {
            const labelId = await createOrGetLabel(labelName);
            
            await db.runAsync(
                'INSERT INTO music_labels (music_id, label_id) VALUES (?, ?)',
                [musicId, labelId]
            );
        }

        await db.execAsync('COMMIT');
        console.log(`Labels assigned to music ID: ${musicId}`);
    } catch (error) {
        await db.execAsync('ROLLBACK');
        console.error("Failed to assign labels to music:", error);
        throw error;
    }
};

/**
 * Saves complete music metadata including labels
 * @param musicId - The ID of the music item
 * @param metadata - The metadata object
 * @param labelNames - Array of label names
 * @returns Promise<void>
 */
export const saveCompleteMetadata = async (
    musicId: number,
    metadata: Omit<MusicMetadata, 'id'>,
    labelNames: string[] = []
): Promise<void> => {
    try {
        // Save metadata
        console.log("Saving complete metadata for music ID:", musicId, " with data: ", metadata, " and labels: ", labelNames);
        await saveMusicMetadata(musicId, metadata);
        
        // Assign labels
        await assignLabelsToMusic(musicId, labelNames);
        
        console.log(`Complete metadata saved for music ID: ${musicId}`);
    } catch (error) {
        console.error("Failed to save complete metadata:", error);
        throw error;
    }
};

/**
 * Retrieves metadata for a music item including labels
 * @param musicId - The ID of the music item
 * @returns Promise<MusicMetadataWithLabels | null>
 */
export const getMusicWithMetadata = async (
    musicId: number
): Promise<MusicMetadataWithLabels | null> => {
    const db = await openDatabase();

    try {
        // Get metadata
        const metadata = await db.getFirstAsync<MusicMetadata>(
            'SELECT * FROM music_metadata WHERE id = ?', [musicId]
        );

        // A score can be opened before its catalogue metadata is completed.
        // Keep the fallback virtual so incomplete-metadata indicators remain accurate.
        const base = !metadata || !metadata.title?.trim()
            ? await db.getFirstAsync<MusicItem>(
                'SELECT * FROM music WHERE id = ?', [musicId]
            )
            : null;
        if (!metadata && !base) return null;
        // Supply a complete virtual record, not a partial object cast to
        // MusicMetadata. Imported PDFs may have no metadata row at all.
        const now = new Date().toISOString();
        const resolvedMetadata: MusicMetadata = {
            id: musicId,
            title: metadata?.title?.trim() ? metadata.title :
                (base?.title?.trim() || base?.original_filename?.replace(/\.pdf$/i, '').trim() || 'Untitled score'),
            document_type: metadata?.document_type || 'Single Work',
            composer: metadata?.composer ?? '',
            arranger: metadata?.arranger ?? '',
            editor: metadata?.editor ?? '',
            publisher: metadata?.publisher ?? '',
            genre: metadata?.genre ?? '',
            key_signature: metadata?.key_signature ?? '',
            time_signature: metadata?.time_signature ?? '',
            page_count: metadata?.page_count ?? 0,
            created_at: metadata?.created_at ?? now,
            updated_at: metadata?.updated_at ?? now,
        };

        // Get labels
        const labels = await db.getAllAsync<{ name: string }>(
            `SELECT l.name 
             FROM labels l 
             JOIN music_labels ml ON l.id = ml.label_id 
             WHERE ml.music_id = ?`, 
            [musicId]
        );

        return {
            ...resolvedMetadata,
            labels: labels.map(l => l.name)
        };
    } catch (error) {
        console.error("Failed to get music metadata:", error);
        throw error;
    }
};

/**
 * Gets all available labels
 * @returns Promise<Label[]>
 */
export const getAllLabels = async (): Promise<Label[]> => {
    const db = await openDatabase();

    console.log("Label DB - ", db)
    
    try {
        const labels = await db.getAllAsync<Label>('SELECT * FROM labels ORDER BY name'); // Seemingly error line
        console.log(labels)
        return labels;
    } catch (error) {
        console.error("Failed to get all labels:", error);
        throw error;
    }
};



export const getMusicWithAllData = async (): Promise<
  MusicItemWithAllData[]
> => {
  const cacheGeneration = getCatalogueCacheGeneration();
  const db = await openDatabase();

  try {
    // 1. Retrieve all music.
    const musicItems =
      await db.getAllAsync<MusicItem>(
        "SELECT * FROM music"
      );

    if (musicItems.length === 0) {
      setCachedCatalogue([], cacheGeneration);
      return [];
    }

    // 2. Retrieve all metadata.
    const metadataItems =
      await db.getAllAsync<MusicMetadata>(
        "SELECT * FROM music_metadata"
      );

    // 3. Retrieve all music-setlist relationships.
    const setlistRows =
      await db.getAllAsync<{
        music_id: number;
        name: string;
      }>(`
        SELECT DISTINCT
          ms.music_id,
          s.name
        FROM music_setlists ms
        INNER JOIN setlists s
          ON s.id = ms.setlist_id
      `);

    // 4. Retrieve all music-label relationships.
    const labelRows =
      await db.getAllAsync<{
        music_id: number;
        name: string;
      }>(`
        SELECT
          ml.music_id,
          l.name
        FROM music_labels ml
        INNER JOIN labels l
          ON l.id = ml.label_id
      `);

    // -----------------------------
    // Build lookup maps
    // -----------------------------

    const metadataById =
      new Map<number, MusicMetadata>();

    const setlistsByMusicId =
      new Map<number, { name: string }[]>();

    const labelsByMusicId =
      new Map<number, string[]>();

    for (const metadata of metadataItems) {
      if (metadata.id != null) {
        metadataById.set(
          metadata.id,
          metadata
        );
      }
    }

    for (const row of setlistRows) {
      const setlists =
        setlistsByMusicId.get(
          row.music_id
        ) ?? [];

      setlists.push({
        name: row.name,
      });

      setlistsByMusicId.set(
        row.music_id,
        setlists
      );
    }

    for (const row of labelRows) {
      const labels =
        labelsByMusicId.get(
          row.music_id
        ) ?? [];

      labels.push(row.name);

      labelsByMusicId.set(
        row.music_id,
        labels
      );
    }

    // -----------------------------
    // Assemble catalogue
    // -----------------------------

    const catalogue = musicItems.map(music => {
      if (music.id == null) {
        throw new Error(
          "Unable to retrieve music item"
        );
      }

      const metadata =
        metadataById.get(music.id);

      const setlists =
        setlistsByMusicId.get(
          music.id
        ) ?? [];

      const labels =
        labelsByMusicId.get(
          music.id
        ) ?? [];

      return {
        ...music,

        setlists: setlists.map(
          setlist => setlist.name
        ),

        metadata: metadata
          ? {
              ...metadata,
              labels,
              setlists,
            }
          : null,
      };
    });

    setCachedCatalogue(catalogue, cacheGeneration);
    
    return catalogue;
  } catch (error) {
    console.error(
      "Error fetching music with setlists and metadata:",
      error
    );

    throw error;
  }
};



/**
 * 
 * @returns 
 */
export const getAllSetlists = async (): Promise<string[]> => {
    const db = await openDatabase();

    try {
        const setlists = await db.getAllAsync<{ setlist_name: string }>(`
            SELECT DISTINCT name as setlist_name
            FROM setlists
            WHERE name IS NOT NULL
            ORDER BY name ASC
        `);

        return setlists.map((g) => g.setlist_name);
    } catch (error) {
        console.error("Error getting all setlists:", error);
        return []; // No fallback 'Unsetlisted' needed here
    }
};
  

export const getSetlistNamesForMusic = async (musicId: number): Promise<string[]> => {
    const db = await openDatabase();

    try {
        // Query to get setlists associated with a specific music item
        // This assumes you have a junction table like 'music_setlists' or similar
        const setlists = await db.getAllAsync<{ setlist_name: string }>(
        `
            SELECT DISTINCT g.name as setlist_name
            FROM setlists g
            INNER JOIN music_setlists mg ON g.id = mg.setlist_id
            WHERE mg.music_id = ?
            ORDER BY g.name ASC
        `,
        [musicId]
        );

        console.log(setlists);

        return setlists.length > 0 ? setlists.map((g) => g.setlist_name) : [];      
    } catch (error) {
        console.error("Error getting setlists for music:", error);
        return []; // Return default setlist on error
    }
};

export const getSetlistEntriesForMusic = async (
  musicId: number
): Promise<SetlistEntry[]> => {
  const db = await openDatabase();

  return db.getAllAsync<SetlistEntry>(
    `
    SELECT
      id,
      music_id,
      setlist_id,
      position,
      entry_title,
      notes,
      start_page,
      end_page
    FROM music_setlists
    WHERE music_id = ?
    ORDER BY setlist_id, position, id
    `,
    [musicId]
  );
};

export const isMusicInSetlist = async (
  musicId: number,
  setlistId: number
): Promise<boolean> => {
  const db = await openDatabase();

  const row = await db.getFirstAsync<{ id: number }>(
    `
    SELECT id
    FROM music_setlists
    WHERE music_id = ?
      AND setlist_id = ?
    LIMIT 1
    `,
    [musicId, setlistId]
  );

  return !!row;
};

// export const getMusicIdsForSetlist = async (
//   setlistId: number
// ): Promise<number[]> => {
//   const db = await openDatabase();

//   const rows = await db.getAllAsync<{ music_id: number }>(
//     `
//     SELECT music_id
//     FROM music_setlists
//     WHERE setlist_id = ?
//     ORDER BY position ASC, music_id ASC
//     `,
//     [setlistId]
//   );

//   return rows.map(r => r.music_id);
// };

export const getSetlistEntries = async (
  setlistId: number
): Promise<SetlistEntry[]> => {
  const db = await openDatabase();

  return db.getAllAsync<SetlistEntry>(
    `
      SELECT
        id,
        music_id,
        setlist_id,
        position,
        entry_title,
        section_name,
        notes,
        start_page,
        end_page
      FROM music_setlists
      WHERE setlist_id = ?
      ORDER BY position ASC, id ASC
    `,
    [setlistId]
  );
};

export const createSetlist = async (
  name: string,
  description: string = "",
  folderId: number | null = null
): Promise<number> => {
  const db = await openDatabase();

  const trimmedName = name.trim();

  if (!trimmedName) {
    throw new Error("Setlist name is required.");
  }

  const now = new Date().toISOString();

  let newId: number | null = null;

  await db.withExclusiveTransactionAsync(
    async tx => {
      if (folderId !== null) {
        const folder = await tx.getFirstAsync(
          `
            SELECT id
            FROM setlist_folders
            WHERE id = ?
          `,
          [folderId]
        );

        if (!folder) {
          throw new Error("Folder not found.");
        }
      }

      const result = await tx.runAsync(
        `
          INSERT INTO setlists (
            name,
            description,
            created_at,
            updated_at
          )
          VALUES (?, ?, ?, ?)
        `,
        [
          trimmedName,
          description.trim(),
          now,
          now,
        ]
      );

      const setlistId = result.lastInsertRowId;

      if (folderId !== null) {
        await tx.runAsync(
          `
            INSERT INTO setlist_folder_memberships (
              folder_id,
              setlist_id
            )
            VALUES (?, ?)
          `,
          [folderId, setlistId]
        );
      }

      newId = setlistId;
    }
  );

  if (newId === null) {
    throw new Error("Could not create setlist.");
  }

  return newId;
};

export async function updateSetlist(
  id: number,
  name: string,
  description?: string
) {
  const db = await openDatabase();
  await db.runAsync(
    `
    UPDATE setlists
    SET name = ?, description = ?, updated_at = datetime('now')
    WHERE id = ?
    `,
    [name, description ?? null, id]
  );
}

export const deleteSetlist = async (id: number) => {
  const db = await openDatabase();
  const raw = await AsyncStorage.getItem("ariascore.cloud.library.binding.v1");
  const binding = raw ? JSON.parse(raw) : null;
  const device = await AsyncStorage.getItem("ariascore.cloud.device.v1");
  await deleteLocalEntity(db,"setlist",id,binding?.enabled && device ? {
    scope:{provider:"google-drive",accountId:binding.accountId,libraryId:binding.rootId},
    device,revisionId:randomUUID(),
  }:undefined);
  clearCachedCatalogue();
}

export const getSetlistSummaries = async () => {
  const db = await openDatabase();

  return db.getAllAsync<{
    id: number;
    name: string;
    description?: string | null;
    item_count: number;
    total_pages: number;
    created_at?: string | null;
    updated_at?: string | null;
    last_opened_at?: string | null;
  }>(`
    SELECT
      s.id,
      s.name,
      s.description,
      s.created_at,
      s.updated_at,
      s.last_opened_at,
      COUNT(ms.id) AS item_count,
      COALESCE(
        SUM(
          CASE
            WHEN ms.start_page IS NOT NULL
            AND ms.end_page IS NOT NULL
            THEN ms.end_page - ms.start_page + 1

            ELSE COALESCE(mm.page_count, 0)
          END
        ),
        0
      ) AS total_pages
    FROM setlists s
    LEFT JOIN music_setlists ms
      ON s.id = ms.setlist_id
    LEFT JOIN music_metadata mm
      ON ms.music_id = mm.id
    GROUP BY
      s.id,
      s.name,
      s.description,
      s.created_at,
      s.updated_at,
      s.last_opened_at
    ORDER BY s.name ASC
  `);
};

export const getSetlistById = async (
  id: number
) => {
  const db = await openDatabase();

  const result = await db.getFirstAsync<{
    id: number;
    name: string;
    description: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
    last_opened_at: string | null;
  }>(
    `
      SELECT
        id,
        name,
        description,
        notes,
        created_at,
        updated_at,
        last_opened_at
      FROM setlists
      WHERE id = ?
    `,
    [id]
  );

  return result ?? null;
};

export const addSetlistEntry = async (
  musicId: number,
  setlistId: number,
  entryTitle: string | null = null,
  startPage: number | null = null,
  endPage: number | null = null
): Promise<number> => {
  const db = await openDatabase();

  const position =
    await getNextSetlistPosition(
      db,
      setlistId
    );

  const result = await db.runAsync(
    `
    INSERT INTO music_setlists (
      music_id,
      setlist_id,
      position,
      entry_title,
      start_page,
      end_page
    )
    VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      musicId,
      setlistId,
      position,
      entryTitle?.trim() || null,
      startPage,
      endPage
    ]
  );

  return result.lastInsertRowId;
};

export const updateSetlistEntry = async (
  entryId: number,
  updates: {
    entryTitle: string | null;
    startPage: number | null;
    endPage: number | null;
  }
): Promise<void> => {
  const db = await openDatabase();

  await db.runAsync(
    `
    UPDATE music_setlists
    SET
      entry_title = ?,
      start_page = ?,
      end_page = ?,
      updated_at = datetime('now')
    WHERE id = ?
    `,
    [
      updates.entryTitle?.trim() || null,
      updates.startPage,
      updates.endPage,
      entryId,
    ]
  );
};

// export const removeMusicFromSetlistById = async (
//   musicId: number,
//   setlistId: number
// ): Promise<void> => {
//   const db = await openDatabase();

//   await db.runAsync(
//     `
//     DELETE FROM music_setlists
//     WHERE music_id = ?
//       AND setlist_id = ?
//     `,
//     [musicId, setlistId]
//   );
// };

export const removeSetlistEntry = async (
  entryId: number
): Promise<void> => {
  const db = await openDatabase();

  await db.runAsync(
    `
    DELETE FROM music_setlists
    WHERE id = ?
    `,
    [entryId]
  );
};

export const saveSetlistProgress = async (
  setlistId: number,
  entryId: number,
  currentPage: number
): Promise<void> => {
  const db = await openDatabase();

  const safePage = Math.max(1, currentPage);

  await db.runAsync(
    `
    INSERT INTO setlist_progress (
      setlist_id,
      setlist_entry_id ,
      page_number,
      updated_at
    )
    VALUES (?, ?, ?, ?)

    ON CONFLICT(setlist_id)
    DO UPDATE SET
      setlist_entry_id = excluded.setlist_entry_id,
      page_number = excluded.page_number,
      updated_at = excluded.updated_at
    `,
    [setlistId, entryId, safePage, new Date().toISOString()]
  );
};

export const getSetlistProgress = async (
  setlistId: number
): Promise<{
  setlist_id: number;
  setlist_entry_id: number;
  page_number: number;
  updated_at: string;
} | null> => {
  const db = await openDatabase();

  const row = await db.getFirstAsync<{
    setlist_id: number;
    setlist_entry_id: number;
    page_number: number;
    updated_at: string;
  }>(
    `
    SELECT setlist_id, setlist_entry_id, page_number, updated_at
    FROM setlist_progress
    WHERE setlist_id = ?
    `,
    [setlistId]
  );

  return row ?? null;
};

export const updateSetlistOrder = async (
  setlistId: number,
  entryIds: number[]
): Promise<void> => {
  const db = await openDatabase();

  await db.withTransactionAsync(async () => {
    for (let i = 0; i < entryIds.length; i++) {
      await db.runAsync(
        `
        UPDATE music_setlists
        SET
          position = ?,
          updated_at = datetime('now')
        WHERE id = ?
          AND setlist_id = ?
        `,
        [
          i + 1,
          entryIds[i],
          setlistId
        ]
      );
    }
  });
};

/** Update section assignments and the canonical playback order atomically. */
export async function updateSetlistSections(setlistId: number, entries: readonly Pick<SetlistEntry, "id" | "section_name">[]): Promise<void> {
  const db = await openDatabase();
  await db.withExclusiveTransactionAsync(async tx => {
    const current = await tx.getAllAsync<{id: number}>("SELECT id FROM music_setlists WHERE setlist_id=?", setlistId);
    const ids = new Set(entries.map(e => e.id));
    if (ids.size !== entries.length || current.length !== ids.size || current.some(e => !ids.has(e.id))) {
      throw Error("The setlist changed. Reload and try again.");
    }
    for (const [index, entry] of entries.entries()) {
      await tx.runAsync("UPDATE music_setlists SET position=?, section_name=?, updated_at=datetime('now') WHERE id=? AND setlist_id=?",
        index + 1, entry.section_name?.trim() || null, entry.id, setlistId);
    }
  });
}

export async function markSetlistOpened(id: number) {
  const db = await openDatabase();
  await db.runAsync(
    `
    UPDATE setlists
    SET last_opened_at = datetime('now')
    WHERE id = ?
    `,
    [id]
  );
}

// BOOKMARK HELPERS

export const addBookmark = async (
    musicId: number,
    pageNumber: number,
    label?: string
): Promise<void> => {
    const db = await openDatabase();

    try {
        await db.runAsync(
            `
            INSERT INTO music_bookmarks (music_id, page_number, label, created_at)
            VALUES (?, ?, ?, ?)
            `,
            [musicId, pageNumber, label || null, new Date().toISOString()]
        );
    } catch (error) {
        console.error("Error adding bookmark:", error);
        throw error;
    }
}

export async function removeBookmark(bookmarkId: number) {
  const db = await openDatabase();

  await db.runAsync(
    `DELETE FROM music_bookmarks WHERE id = ?`,
    [bookmarkId]
  );
}

export const updateBookmarkLabel = async (
  bookmarkId: number,
  label?: string
): Promise<void> => {
  const db = await openDatabase();

  await db.runAsync(
    `
    UPDATE music_bookmarks
    SET label = ?
    WHERE id = ?
    `,
    [
      label?.trim() || null,
      bookmarkId,
    ]
  );
};

export const getBookmarksForScore = async (musicId: number): Promise<Array<{ id: number, page_number: number, label?: string }>> => {
    const db = await openDatabase();

    try {
        const bookmarks = await db.getAllAsync<{
            id: number;
            page_number: number;
            label?: string;
        }>(
            `
            SELECT id, page_number, label
            FROM music_bookmarks
            WHERE music_id = ?
            ORDER BY created_at DESC
            `,
            [musicId]
        );

        return bookmarks;
    } catch (error) {
        console.error("Error getting bookmarks for music:", error);
        throw error;
    }
};

export const isBookmarked = async (musicId: number, pageNumber: number): Promise<boolean> => {
    const db = await openDatabase();

    try {
        const bookmark = await db.getFirstAsync<{ id: number }>(
            `
            SELECT id
            FROM music_bookmarks
            WHERE music_id = ? AND page_number = ?
            `,
            [musicId, pageNumber]
        );

        return !!bookmark;
    } catch (error) {
        console.error("Error checking if music is bookmarked:", error);
        throw error;
    }
};
