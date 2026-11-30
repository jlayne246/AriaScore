
import { openDatabase } from "../database";

export type BulkMembershipOperation =
  | "add"
  | "move"
  | "remove";

export interface BulkMembershipOptions {
  operation: BulkMembershipOperation;

  sourceFolderId?: number | null;
  destinationFolderId?: number | null;
}

export interface BulkDuplicateOptions {
  copyReaderSettings: boolean;
  copyFolderMemberships: boolean;
}

/**
 * Add, move or remove multiple setlist memberships.
 */
export async function bulkUpdateMemberships(
  setlistIds: number[],
  options: BulkMembershipOptions
): Promise<void> {
  const ids = [...new Set(setlistIds)];

  if (ids.length === 0) return;

  const {
    operation,
    sourceFolderId = null,
    destinationFolderId = null,
  } = options;

  if (
    operation === "add" &&
    destinationFolderId === null
  ) {
    throw new Error("Select a destination folder.");
  }

  if (
    operation === "remove" &&
    sourceFolderId === null
  ) {
    throw new Error("Select a source folder.");
  }

  if (
    operation === "move" &&
    sourceFolderId === destinationFolderId
  ) {
    throw new Error("Select a different destination.");
  }

  const db = await openDatabase();

  await db.withExclusiveTransactionAsync(
    async tx => {
      const folderIds = new Set(
        [sourceFolderId, destinationFolderId]
          .filter(
            (id): id is number => id !== null
          )
      );

      for (const folderId of folderIds) {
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

      for (const setlistId of ids) {
        const setlist = await tx.getFirstAsync(
          `
            SELECT id
            FROM setlists
            WHERE id = ?
          `,
          [setlistId]
        );

        if (!setlist) {
          throw new Error("Setlist not found.");
        }

        if (
          operation !== "add" &&
          sourceFolderId !== null
        ) {
          const membership =
            await tx.getFirstAsync(
              `
                SELECT setlist_id
                FROM setlist_folder_memberships
                WHERE folder_id = ?
                AND setlist_id = ?
              `,
              [sourceFolderId, setlistId]
            );

          if (!membership) {
            throw new Error(
              "A source folder membership no longer exists."
            );
          }
        }

        if (
          operation === "move" &&
          sourceFolderId === null
        ) {
          const membership =
            await tx.getFirstAsync(
              `
                SELECT folder_id
                FROM setlist_folder_memberships
                WHERE setlist_id = ?
                LIMIT 1
              `,
              [setlistId]
            );

          if (membership) {
            throw new Error(
              "The selected setlist is no longer unfiled."
            );
          }
        }

        // Add the destination membership.
        if (
          operation !== "remove" &&
          destinationFolderId !== null
        ) {
          await tx.runAsync(
            `
              INSERT INTO setlist_folder_memberships (
                folder_id,
                setlist_id
              )
              VALUES (?, ?)

              ON CONFLICT(folder_id, setlist_id)
              DO NOTHING
            `,
            [destinationFolderId, setlistId]
          );
        }

        // Remove only the source membership.
        if (
          operation !== "add" &&
          sourceFolderId !== null
        ) {
          await tx.runAsync(
            `
              DELETE FROM setlist_folder_memberships
              WHERE folder_id = ?
              AND setlist_id = ?
            `,
            [sourceFolderId, setlistId]
          );
        }
      }
    }
  );
}

/**
 * Duplicate multiple setlists atomically.
 */
export async function bulkDuplicateSetlists(
  setlistIds: number[],
  options: BulkDuplicateOptions
): Promise<number[]> {
  const ids = [...new Set(setlistIds)];

  if (ids.length === 0) return [];

  const db = await openDatabase();

  const duplicateIds: number[] = [];

  await db.withExclusiveTransactionAsync(
    async tx => {
      const existingNames =
        await tx.getAllAsync<{
          name: string;
        }>(`
          SELECT name FROM setlists
        `);

      const names = new Set(
        existingNames.map(
          item => item.name.toLowerCase()
        )
      );

      const now = new Date().toISOString();

      for (const sourceId of ids) {
        const source = await tx.getFirstAsync<{
            name: string;
            description: string | null;
            notes: string | null;
        }>(
            `
                SELECT
                name,
                description,
                notes
                FROM setlists
                WHERE id = ?
            `,
            [sourceId]
        );

        if (!source) {
          throw new Error(
            "Source setlist not found."
          );
        }

        const baseName = source.name.replace(
          /\s+\(Copy(?: \d+)?\)$/i,
          ""
        );

        let name = `${baseName} (Copy)`;
        let counter = 2;

        while (names.has(name.toLowerCase())) {
          name = `${baseName} (Copy ${counter})`;
          counter++;
        }

        names.add(name.toLowerCase());

        const result = await tx.runAsync(
            `
                INSERT INTO setlists (
                name,
                description,
                notes,
                created_at,
                updated_at,
                last_opened_at
                )
                VALUES (?, ?, ?, ?, ?, NULL)
            `,
            [
                name,
                source.description,
                source.notes,
                now,
                now,
            ]
        );

        const duplicateId =
          result.lastInsertRowId;

        await tx.runAsync(
            `
                INSERT INTO music_setlists (
                music_id,
                setlist_id,
                position,
                entry_title,
                notes,
                start_page,
                end_page,
                created_at,
                updated_at
                )

                SELECT
                music_id,
                ?,
                position,
                entry_title,
                notes,
                start_page,
                end_page,
                ?,
                ?

                FROM music_setlists
                WHERE setlist_id = ?
                ORDER BY position, id
            `,
            [
                duplicateId,
                now,
                now,
                sourceId,
            ]
          );

        if (options.copyReaderSettings) {
          await tx.runAsync(
            `
              INSERT INTO setlist_settings (
                setlist_id,
                key,
                value
              )

              SELECT ?, key, value
              FROM setlist_settings
              WHERE setlist_id = ?
            `,
            [duplicateId, sourceId]
          );
        }

        if (options.copyFolderMemberships) {
          await tx.runAsync(
            `
              INSERT INTO setlist_folder_memberships (
                folder_id,
                setlist_id
              )

              SELECT folder_id, ?
              FROM setlist_folder_memberships
              WHERE setlist_id = ?
            `,
            [duplicateId, sourceId]
          );
        }

        duplicateIds.push(duplicateId);
      }
    }
  );

  return duplicateIds;
}

/**
 * Delete selected setlists without
 * deleting their underlying scores.
 */
export async function bulkDeleteSetlists(
  setlistIds: number[]
): Promise<void> {
  const ids = [...new Set(setlistIds)];

  if (ids.length === 0) return;

  const db = await openDatabase();

  await db.withExclusiveTransactionAsync(
    async tx => {
      for (const id of ids) {
        // Explicitly clear dependent records.
        await tx.runAsync(
          `DELETE FROM setlist_progress
           WHERE setlist_id = ?`,
          [id]
        );

        await tx.runAsync(
          `DELETE FROM setlist_settings
           WHERE setlist_id = ?`,
          [id]
        );

        await tx.runAsync(
          `DELETE FROM setlist_folder_memberships
           WHERE setlist_id = ?`,
          [id]
        );

        await tx.runAsync(
          `DELETE FROM music_setlists
           WHERE setlist_id = ?`,
          [id]
        );

        await tx.runAsync(
          `DELETE FROM setlists WHERE id = ?`,
          [id]
        );
      }
    }
  );
}
