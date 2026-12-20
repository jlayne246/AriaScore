import type { SQLiteDatabase } from "expo-sqlite";

/** Metadata and progress share the identity of their owning entity.
 * Join identities will be composed from stable endpoint IDs, not row IDs.
 */
export const CLOUD_ID_TABLES = {
  score: "music",
  label: "labels",
  setlist: "setlists",
  "setlist-folder": "setlist_folders",
  "setlist-entry": "music_setlists",
  bookmark: "music_bookmarks",
} as const;
export type LocalIdentityKind = keyof typeof CLOUD_ID_TABLES;

// SQLite's randomblob is available without new native modules. RFC 4122 v4 shape.
const uuidSql = "(lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))))";

/**
 * Explicit opt-in migration; deliberately NOT wired into application startup.
 * Call only after base tables exist, with the library paused. A restore/reset
 * coordinator must preserve or invalidate cloud state before activation.
 * Identity follows the row, not an integer-keyed sidecar that can outlive it.
 */
export async function migrateCloudIdentities(db: SQLiteDatabase): Promise<void> {
  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const table of Object.values(CLOUD_ID_TABLES)) {
      const columns = await tx.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
      if (!columns.some((column) => column.name === "id")) {
        throw new Error(`Missing identity source table: ${table}`);
      }
      if (!columns.some((column) => column.name === "cloud_id")) {
        await tx.execAsync(`ALTER TABLE ${table} ADD COLUMN cloud_id TEXT;`);
      }
      await tx.execAsync(`
        UPDATE ${table} SET cloud_id = ${uuidSql} WHERE cloud_id IS NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS cloud_identity_${table} ON ${table}(cloud_id);
        CREATE TRIGGER IF NOT EXISTS cloud_identity_insert_${table}
        AFTER INSERT ON ${table}
        WHEN NEW.cloud_id IS NULL
        BEGIN
          UPDATE ${table} SET cloud_id = ${uuidSql} WHERE id = NEW.id;
        END;
      `);
    }
  });
}

export async function getCloudIdentity(
  db: Pick<SQLiteDatabase, "getFirstAsync">,
  kind: LocalIdentityKind,
  localId: number,
): Promise<string | null> {
  const row = await db.getFirstAsync<{ cloud_id: string | null }>(
    `SELECT cloud_id FROM ${CLOUD_ID_TABLES[kind]} WHERE id = ?`,
    localId,
  );
  return row?.cloud_id ?? null;
}
