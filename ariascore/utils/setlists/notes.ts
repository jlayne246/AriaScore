
import { openDatabase } from "../database";

/**
 * Normalise empty notes to NULL while preserving
 * meaningful multiline formatting.
 */
function normaliseNotes(
  notes: string | null
): string | null {
  return notes?.trim() || null;
}

/**
 * Retrieve general notes for a setlist.
 */
export async function getSetlistNotes(
  setlistId: number
): Promise<string | null> {
  const db = await openDatabase();

  const result = await db.getFirstAsync<{
    notes: string | null;
  }>(
    `
      SELECT notes
      FROM setlists
      WHERE id = ?
    `,
    [setlistId]
  );

  return result?.notes ?? null;
}

/**
 * Update general performance notes.
 */
export async function updateSetlistNotes(
  setlistId: number,
  notes: string | null
): Promise<void> {
  const db = await openDatabase();

  const result = await db.runAsync(
    `
      UPDATE setlists
      SET
        notes = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `,
    [
      normaliseNotes(notes),
      setlistId,
    ]
  );

  if (result.changes === 0) {
    throw new Error("Setlist not found.");
  }
}

/**
 * Retrieve notes for an individual setlist entry.
 */
export async function getSetlistEntryNotes(
  entryId: number
): Promise<string | null> {
  const db = await openDatabase();

  const result = await db.getFirstAsync<{
    notes: string | null;
  }>(
    `
      SELECT notes
      FROM music_setlists
      WHERE id = ?
    `,
    [entryId]
  );

  return result?.notes ?? null;
}

/**
 * Update performance notes for an individual entry.
 *
 * Also update the parent setlist's modification
 * timestamp.
 */
export async function updateSetlistEntryNotes(
  entryId: number,
  notes: string | null
): Promise<void> {
  const db = await openDatabase();

  await db.withExclusiveTransactionAsync(
    async tx => {
      const entry = await tx.getFirstAsync<{
        setlist_id: number;
      }>(
        `
          SELECT setlist_id
          FROM music_setlists
          WHERE id = ?
        `,
        [entryId]
      );

      if (!entry) {
        throw new Error(
          "Setlist entry not found."
        );
      }

      await tx.runAsync(
        `
          UPDATE music_setlists
          SET
            notes = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `,
        [
          normaliseNotes(notes),
          entryId,
        ]
      );

      await tx.runAsync(
        `
          UPDATE setlists
          SET updated_at = datetime('now')
          WHERE id = ?
        `,
        [entry.setlist_id]
      );
    }
  );
}
