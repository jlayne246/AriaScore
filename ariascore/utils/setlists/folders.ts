
import { openDatabase } from "../database";

import type {
  SetlistFolder,
  SetlistFolderSummary,
} from "../../types";

/**
 * Retrieve all folders with their immediate
 * folder and setlist membership counts.
 */
export async function getSetlistFolders():
  Promise<SetlistFolderSummary[]> {

  const db = await openDatabase();

  return db.getAllAsync<SetlistFolderSummary>(`
    SELECT
      f.*,

      (
        SELECT COUNT(*)
        FROM setlist_folders child
        WHERE child.parent_id = f.id
      ) AS folder_count,

      (
        SELECT COUNT(*)
        FROM setlist_folder_memberships m
        WHERE m.folder_id = f.id
      ) AS setlist_count

    FROM setlist_folders f

    ORDER BY f.name COLLATE NOCASE
  `);
}

/**
 * Retrieve an individual folder.
 */
export async function getSetlistFolderById(
  folderId: number
): Promise<SetlistFolder | null> {

  const db = await openDatabase();

  return db.getFirstAsync<SetlistFolder>(
    `
      SELECT *
      FROM setlist_folders
      WHERE id = ?
    `,
    [folderId]
  );
}

/**
 * Retrieve folders belonging directly to
 * the supplied parent.
 *
 * A null parent represents the root.
 */
export async function getSetlistChildFolders(
  parentId: number | null = null
): Promise<SetlistFolderSummary[]> {

  const folders = await getSetlistFolders();

  return folders.filter(
    folder => folder.parent_id === parentId
  );
}

/**
 * Create a new folder.
 */
export async function createSetlistFolder(
  name: string,
  parentId: number | null = null
): Promise<number> {

  const db = await openDatabase();
  const trimmedName = name.trim();

  if (!trimmedName) {
    throw new Error("Folder name is required.");
  }

  const result = await db.runAsync(
    `
      INSERT INTO setlist_folders (
        name,
        parent_id
      )
      VALUES (?, ?)
    `,
    [trimmedName, parentId]
  );

  return result.lastInsertRowId;
}

/**
 * Rename an existing folder.
 */
export async function renameSetlistFolder(
  folderId: number,
  name: string
): Promise<void> {

  const db = await openDatabase();
  const trimmedName = name.trim();

  if (!trimmedName) {
    throw new Error("Folder name is required.");
  }

  const result = await db.runAsync(
    `
      UPDATE setlist_folders

      SET
        name = ?,
        updated_at = datetime('now')

      WHERE id = ?
    `,
    [trimmedName, folderId]
  );

  if (result.changes === 0) {
    throw new Error("Folder not found.");
  }
}

/**
 * Retrieve all descendants of a folder.
 */
export async function getSetlistFolderDescendants(
  folderId: number
): Promise<SetlistFolder[]> {

  const db = await openDatabase();

  return db.getAllAsync<SetlistFolder>(
    `
      WITH RECURSIVE descendants(id) AS (
        SELECT id
        FROM setlist_folders
        WHERE parent_id = ?

        UNION

        SELECT f.id
        FROM setlist_folders f
        INNER JOIN descendants d
          ON f.parent_id = d.id
      )

      SELECT f.*
      FROM setlist_folders f
      INNER JOIN descendants d
        ON f.id = d.id
    `,
    [folderId]
  );
}

/**
 * Move a folder to another parent.
 *
 * The SQL condition prevents circular
 * folder relationships.
 */
export async function moveSetlistFolder(
  folderId: number,
  newParentId: number | null
): Promise<void> {

  const db = await openDatabase();

  if (folderId === newParentId) {
    throw new Error(
      "A folder cannot contain itself."
    );
  }

  const result = await db.runAsync(
    `
      WITH RECURSIVE descendants(id) AS (
        SELECT id
        FROM setlist_folders
        WHERE id = ?

        UNION

        SELECT f.id
        FROM setlist_folders f
        INNER JOIN descendants d
          ON f.parent_id = d.id
      )

      UPDATE setlist_folders

      SET
        parent_id = ?,
        updated_at = datetime('now')

      WHERE id = ?

      AND (
        ? IS NULL
        OR (
          EXISTS (
            SELECT 1
            FROM setlist_folders
            WHERE id = ?
          )

          AND NOT EXISTS (
            SELECT 1
            FROM descendants
            WHERE id = ?
          )
        )
      )
    `,
    [
      folderId,
      newParentId,
      folderId,
      newParentId,
      newParentId,
      newParentId,
    ]
  );

  if (result.changes === 0) {
    throw new Error(
      "Invalid folder destination."
    );
  }
}

/**
 * Delete a folder without deleting
 * its underlying setlists.
 *
 * Immediate child folders are promoted
 * to the deleted folder's parent.
 *
 * Setlist memberships in the deleted
 * folder are removed.
 */
export async function deleteSetlistFolder(
  folderId: number
): Promise<void> {

  const db = await openDatabase();

  await db.withExclusiveTransactionAsync(
    async tx => {

      const folder =
        await tx.getFirstAsync<SetlistFolder>(
          `
            SELECT *
            FROM setlist_folders
            WHERE id = ?
          `,
          [folderId]
        );

      if (!folder) {
        throw new Error("Folder not found.");
      }

      // Promote immediate child folders.
      await tx.runAsync(
        `
          UPDATE setlist_folders

          SET
            parent_id = ?,
            updated_at = datetime('now')

          WHERE parent_id = ?
        `,
        [folder.parent_id, folderId]
      );

      // Remove membership references.
      await tx.runAsync(
        `
          DELETE FROM setlist_folder_memberships
          WHERE folder_id = ?
        `,
        [folderId]
      );

      // Delete the folder itself.
      await tx.runAsync(
        `
          DELETE FROM setlist_folders
          WHERE id = ?
        `,
        [folderId]
      );
    }
  );
}
