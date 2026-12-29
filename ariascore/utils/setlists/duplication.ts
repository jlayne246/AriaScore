
import { openDatabase } from "../database";

import type {
  DuplicateSetlistOptions,
} from "./types";

/**
 * Generate a unique suggested name for
 * a duplicated setlist.
 *
 * Examples:
 * Advent Sunday (Copy)
 * Advent Sunday (Copy 2)
 * Advent Sunday (Copy 3)
 */
export async function getDuplicateSetlistName(
  setlistId: number
): Promise<string> {

  const db = await openDatabase();

  const source = await db.getFirstAsync<{
    name: string;
  }>(
    `
      SELECT name
      FROM setlists
      WHERE id = ?
    `,
    [setlistId]
  );

  if (!source) {
    throw new Error("Setlist not found.");
  }

  const existingNames =
    await db.getAllAsync<{
      name: string;
    }>(`
      SELECT name
      FROM setlists
    `);

  const names = new Set(
    existingNames.map(
      item => item.name.toLowerCase()
    )
  );

  const baseName = source.name.replace(
    /\s+\(Copy(?: \d+)?\)$/i,
    ""
  );

  let candidate = `${baseName} (Copy)`;
  let counter = 2;

  while (names.has(candidate.toLowerCase())) {
    candidate =
      `${baseName} (Copy ${counter})`;

    counter++;
  }

  return candidate;
}

/**
 * Duplicate a setlist and its entries.
 *
 * The duplicate has independent entries
 * and settings, but shares the underlying
 * Library scores.
 */
export async function duplicateSetlist(
  sourceSetlistId: number,
  options: DuplicateSetlistOptions
): Promise<number> {

  const db = await openDatabase();

  const name = options.name.trim();

  if (!name) {
    throw new Error(
      "Setlist name is required."
    );
  }

  let newSetlistId: number | null = null;

  await db.withExclusiveTransactionAsync(
    async tx => {

      const source = await tx.getFirstAsync<{
        id: number;
        description: string | null;
        notes: string | null;
      }>(
        `
          SELECT
            id,
            description,
            notes

          FROM setlists

          WHERE id = ?
        `,
        [sourceSetlistId]
      );

      if (!source) {
        throw new Error(
          "Source setlist not found."
        );
      }

      const existing =
        await tx.getFirstAsync<{
          id: number;
        }>(
          `
            SELECT id
            FROM setlists

            WHERE name = ? COLLATE NOCASE
          `,
          [name]
        );

      if (existing) {
        throw new Error(
          "A setlist with that name already exists."
        );
      }

      const now = new Date().toISOString();

      // Create the independent setlist.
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

      // Copy entries, excerpts and order.
      await tx.runAsync(
        `
            INSERT INTO music_setlists (
            music_id,
            setlist_id,
            position,
            entry_title,
            section_name,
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
            section_name,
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
            sourceSetlistId,
        ]
      );

      // Optionally copy Reader settings.
      if (options.copyReaderSettings) {
        await tx.runAsync(
          `
            INSERT INTO setlist_settings (
              setlist_id,
              key,
              value
            )

            SELECT
              ?,
              key,
              value

            FROM setlist_settings

            WHERE setlist_id = ?
          `,
          [
            duplicateId,
            sourceSetlistId,
          ]
        );
      }

      // Optionally copy folder memberships.
      if (options.copyFolderMemberships) {
        await tx.runAsync(
          `
            INSERT INTO setlist_folder_memberships (
              folder_id,
              setlist_id
            )

            SELECT
              folder_id,
              ?

            FROM setlist_folder_memberships

            WHERE setlist_id = ?
          `,
          [
            duplicateId,
            sourceSetlistId,
          ]
        );
      }

      newSetlistId = duplicateId;
    }
  );

  if (newSetlistId === null) {
    throw new Error(
      "Setlist duplication failed."
    );
  }

  return newSetlistId;
}
