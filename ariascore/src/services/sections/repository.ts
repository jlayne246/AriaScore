import { initDB, openDatabase } from '../../../utils/database';
import { decodeSections, validateSections } from './model';
import type { ScoreSection } from './model';

// Per-score settings are restored with portable backups and cascade on score deletion.
export const SCORE_CONTENTS_KEY = 'score_contents_v1';

export async function loadSections(musicId: number): Promise<ScoreSection[]> {
  await initDB();
  const db = await openDatabase();
  const row = await db.getFirstAsync<{value: string}>('SELECT value FROM music_settings WHERE music_id = ? AND key = ?', musicId, SCORE_CONTENTS_KEY);
  return decodeSections(row?.value ?? null);
}

export async function saveSections(musicId: number, sections: ScoreSection[], pageCount: number): Promise<void> {
  if (!Number.isSafeInteger(pageCount) || pageCount < 1) throw new Error('The score page count is unavailable.');
  validateSections(sections, pageCount);
  await initDB();
  const db = await openDatabase();
  await db.runAsync('INSERT INTO music_settings (music_id, key, value) VALUES (?, ?, ?) ON CONFLICT(music_id, key) DO UPDATE SET value=excluded.value', musicId, SCORE_CONTENTS_KEY, JSON.stringify(sections));
}
