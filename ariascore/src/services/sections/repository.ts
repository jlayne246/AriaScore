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

/** One query for the Practice picker; scores with no/invalid contents stay available for manual excerpts. */
export async function loadSectionIndex(): Promise<Map<number, ScoreSection[]>> {
  await initDB();
  const db = await openDatabase();
  const rows = await db.getAllAsync<{music_id:number;value:string}>('SELECT music_id, value FROM music_settings WHERE key = ?', SCORE_CONTENTS_KEY);
  const index = new Map<number, ScoreSection[]>();
  for (const row of rows) {
    try {
      const sections=decodeSections(row.value);
      if(sections.length)index.set(row.music_id,sections);
    } catch {
      // An invalid contents record must not prevent other scores from loading.
      console.warn('Unable to load contents for score',row.music_id);
    }
  }
  return index;
}

export async function saveSections(musicId: number, sections: ScoreSection[], pageCount: number): Promise<void> {
  if (!Number.isSafeInteger(pageCount) || pageCount < 1) throw new Error('The score page count is unavailable.');
  validateSections(sections, pageCount);
  await initDB();
  const db = await openDatabase();
  await db.runAsync('INSERT INTO music_settings (music_id, key, value) VALUES (?, ?, ?) ON CONFLICT(music_id, key) DO UPDATE SET value=excluded.value', musicId, SCORE_CONTENTS_KEY, JSON.stringify(sections));
}
