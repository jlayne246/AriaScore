
import { openDatabase } from "../database";

import type {
  SetlistFolder,
} from "../../types";

/**
 * Retrieve the IDs of all folders
 * containing a particular setlist.
 */
export async function getSetlistFolderIds(
  setlistId: number
): Promise<number[]> {

  const db = await openDatabase();

  const rows = await db.getAllAsync<{
    folder_id: number;
  }>(
    `
      SELECT folder_id

      FROM setlist_folder_memberships

      WHERE setlist_id = ?
    `,
    [setlistId]
  );

  return rows.map(row => row.folder_id);
}

/**
 * Retrieve all folder objects associated
 * with a setlist.
 */
export async function getFoldersForSetlist(
  setlistId: number
): Promise<SetlistFolder[]> {

  const db = await openDatabase();

  return db.getAllAsync<SetlistFolder>(
    `
      SELECT f.*

      FROM setlist_folders f

      INNER JOIN setlist_folder_memberships m
        ON m.folder_id = f.id

      WHERE m.setlist_id = ?

      ORDER BY f.name COLLATE NOCASE
    `,
    [setlistId]
  );
}

/**
 * Retrieve IDs of setlists directly
 * associated with a folder.
 */
export async function getSetlistIdsInFolder(
  folderId: number
): Promise<number[]> {

  const db = await openDatabase();

  const rows = await db.getAllAsync<{
    setlist_id: number;
  }>(
    `
      SELECT setlist_id

      FROM setlist_folder_memberships

      WHERE folder_id = ?
    `,
    [folderId]
  );

  return rows.map(row => row.setlist_id);
}

/**
 * Add a setlist to another folder
 * without removing existing memberships.
 */
export async function addSetlistToFolder(
  setlistId: number,
  folderId: number
): Promise<void> {

  const db = await openDatabase();

  await db.runAsync(
    `
      INSERT INTO setlist_folder_memberships (
        folder_id,
        setlist_id
      )
      VALUES (?, ?)

      ON CONFLICT(folder_id, setlist_id)
      DO NOTHING
    `,
    [folderId, setlistId]
  );
}

/**
 * Remove a folder membership without
 * deleting the underlying setlist.
 */
export async function removeSetlistFromFolder(
  setlistId: number,
  folderId: number
): Promise<void> {

  const db = await openDatabase();

  await db.runAsync(
    `
      DELETE FROM setlist_folder_memberships

      WHERE folder_id = ?
      AND setlist_id = ?
    `,
    [folderId, setlistId]
  );
}

/**
 * Replace all folder memberships
 * for a setlist.
 *
 * Used by the membership selector modal.
 */
export async function updateSetlistFolderMemberships(
  setlistId: number,
  folderIds: number[]
): Promise<void> {

  const db = await openDatabase();

  const uniqueFolderIds = [
    ...new Set(folderIds),
  ];

  await db.withExclusiveTransactionAsync(
    async tx => {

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

      for (const folderId of uniqueFolderIds) {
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

      await tx.runAsync(
        `
          DELETE FROM setlist_folder_memberships
          WHERE setlist_id = ?
        `,
        [setlistId]
      );

      for (const folderId of uniqueFolderIds) {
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
    }
  );
}

/**
 * Retrieve all setlists without any
 * associated folders.
 */
export async function getUnfiledSetlistIds():
  Promise<number[]> {

  const db = await openDatabase();

  const rows = await db.getAllAsync<{
    id: number;
  }>(`
    SELECT s.id

    FROM setlists s

    WHERE NOT EXISTS (
      SELECT 1
      FROM setlist_folder_memberships m
      WHERE m.setlist_id = s.id
    )
  `);

  return rows.map(row => row.id);
}

/**
 * Retrieve all folder memberships.
 *
 * Used for bulk loading and filtering.
 */
export async function getAllSetlistFolderMemberships():
  Promise<{
    folder_id: number;
    setlist_id: number;
  }[]> {

  const db = await openDatabase();

  return db.getAllAsync<{
    folder_id: number;
    setlist_id: number;
  }>(`
    SELECT
      folder_id,
      setlist_id

    FROM setlist_folder_memberships
  `);
}
