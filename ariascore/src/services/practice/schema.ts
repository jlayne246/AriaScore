import type { SQLiteDatabase } from 'expo-sqlite';
// The practice schema is additive and independent of the library's schema version.
export const PRACTICE_SCHEMA = `
CREATE TABLE IF NOT EXISTS practice_targets (
  id TEXT PRIMARY KEY,
  music_id INTEGER NOT NULL REFERENCES music(id) ON DELETE CASCADE,
  identity_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL CHECK(length(trim(label)) > 0),
  start_page INTEGER, end_page INTEGER,
  parts_json TEXT NOT NULL DEFAULT 'null',
  phase TEXT NOT NULL DEFAULT 'exploration' CHECK(phase IN ('exploration','acquisition','consolidation','refinement','performance-ready','maintenance')),
  difficulty INTEGER CHECK(difficulty BETWEEN 1 AND 5),
  proficiency INTEGER CHECK(proficiency BETWEEN 1 AND 5),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
  deadline_on TEXT, override_on TEXT,
  target_tempo INTEGER CHECK(target_tempo BETWEEN 20 AND 400),
  retention_interval_days INTEGER CHECK(retention_interval_days >= 1),
  retention_due_on TEXT, last_reviewed_on TEXT, algorithm_version TEXT,
  archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
  CHECK((start_page IS NULL AND end_page IS NULL) OR
        (start_page IS NOT NULL AND end_page IS NOT NULL AND start_page >= 1 AND end_page >= start_page))
);
CREATE INDEX IF NOT EXISTS idx_practice_targets_music ON practice_targets(music_id, archived);
CREATE INDEX IF NOT EXISTS idx_practice_targets_due ON practice_targets(archived, retention_due_on);
CREATE TABLE IF NOT EXISTS practice_sessions (
  id TEXT PRIMARY KEY,
  target_id TEXT REFERENCES practice_targets(id) ON DELETE SET NULL,
  score_title TEXT NOT NULL,
  target_label TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  active_seconds INTEGER NOT NULL DEFAULT 0 CHECK(active_seconds >= 0),
  status TEXT NOT NULL CHECK(status IN ('paused','running','review','completed','cancelled')),
  outcome TEXT CHECK(outcome IN ('again','hard','good','easy')),
  achieved_tempo INTEGER CHECK(achieved_tempo BETWEEN 20 AND 400),
  notes TEXT NOT NULL DEFAULT '',
  review_before_json TEXT, review_after_json TEXT,
  CHECK(status != 'completed' OR (outcome IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_practice_one_pending
ON practice_sessions((1)) WHERE status IN ('paused','running','review');
CREATE INDEX IF NOT EXISTS idx_practice_history ON practice_sessions(completed_at);
-- Keep immutable session snapshots even on library deletion. Triggers also
-- protect the exclusive restore connection where FK enforcement can differ.
CREATE TRIGGER IF NOT EXISTS practice_target_deleted BEFORE DELETE ON practice_targets
BEGIN
  UPDATE practice_sessions SET target_id=NULL,
    status=CASE WHEN status IN ('paused','running','review') THEN 'cancelled' ELSE status END
    WHERE target_id=OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS practice_music_deleted BEFORE DELETE ON music
BEGIN
  DELETE FROM practice_targets WHERE music_id=OLD.id;
END;
`;

// Repertoires are organisational contexts, never copies of learning profiles.
export const PRACTICE_REPERTOIRE_SCHEMA = `
CREATE TABLE IF NOT EXISTS practice_repertoires (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name))>0),
  kind TEXT NOT NULL CHECK(kind IN ('custom','linked','imported')),
  setlist_id INTEGER REFERENCES setlists(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
  deadline_on TEXT,
  planned_minutes INTEGER NOT NULL DEFAULT 30 CHECK(planned_minutes BETWEEN 1 AND 1440),
  archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
  CHECK((kind='linked' AND setlist_id IS NOT NULL) OR (kind!='linked' AND setlist_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_practice_linked_setlist ON practice_repertoires(setlist_id) WHERE kind='linked';
CREATE TABLE IF NOT EXISTS practice_repertoire_members (
  repertoire_id TEXT NOT NULL REFERENCES practice_repertoires(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position>=0),
  target_id TEXT NOT NULL REFERENCES practice_targets(id) ON DELETE CASCADE,
  label TEXT,
  PRIMARY KEY(repertoire_id,position)
);
CREATE INDEX IF NOT EXISTS idx_practice_repertoire_target ON practice_repertoire_members(target_id);
CREATE TRIGGER IF NOT EXISTS practice_setlist_deleted BEFORE DELETE ON setlists BEGIN
  UPDATE practice_repertoires SET kind='imported',setlist_id=NULL WHERE setlist_id=OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS practice_repertoire_target_deleted BEFORE DELETE ON practice_targets BEGIN
  DELETE FROM practice_repertoire_members WHERE target_id=OLD.id;
END;
`;

// Add rather than rebuild tables: no session, target or membership IDs change.
// Projection to the legacy text column keeps existing three-level data readable.
export async function migratePracticePriority(db:SQLiteDatabase){
  await db.withExclusiveTransactionAsync(async tx=>{
    for(const table of ['practice_targets','practice_repertoires']){
      const columns=await tx.getAllAsync<{name:string}>(`PRAGMA table_info(${table})`);
      if(columns.some(c=>c.name==='priority_level'))continue;
      await tx.execAsync(`ALTER TABLE ${table} ADD COLUMN priority_level INTEGER NOT NULL DEFAULT 3 CHECK(priority_level IN (1,2,3,4,5));
        UPDATE ${table} SET priority_level=CASE priority WHEN 'low' THEN 2 WHEN 'high' THEN 4 ELSE 3 END;`);
    }
  });
}

// Independent musicianship activity logs and dated performance contexts.
export const PRACTICE_JOURNAL_EVENTS_SCHEMA = `
CREATE TABLE IF NOT EXISTS practice_routines (
 id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(trim(name))>0)
);
CREATE TABLE IF NOT EXISTS practice_routine_items (
 routine_id TEXT NOT NULL REFERENCES practice_routines(id) ON DELETE CASCADE,
 position INTEGER NOT NULL CHECK(position>=0),
 target_id TEXT NOT NULL REFERENCES practice_targets(id) ON DELETE CASCADE,
 minutes INTEGER NOT NULL CHECK(minutes BETWEEN 1 AND 1440), entry_label TEXT,
 PRIMARY KEY(routine_id,position)
);
CREATE TRIGGER IF NOT EXISTS routine_target_deleted BEFORE DELETE ON practice_targets BEGIN
 DELETE FROM practice_routine_items WHERE target_id=OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS routine_deleted BEFORE DELETE ON practice_routines BEGIN
 DELETE FROM practice_routine_items WHERE routine_id=OLD.id;
END;
CREATE TABLE IF NOT EXISTS practice_activity_logs (
 id TEXT PRIMARY KEY, day TEXT NOT NULL, category TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title))>0),
 active_seconds INTEGER NOT NULL CHECK(active_seconds BETWEEN 1 AND 86400), notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_activity_day ON practice_activity_logs(day);
CREATE TABLE IF NOT EXISTS music_events (
 id TEXT PRIMARY KEY, title TEXT NOT NULL CHECK(length(trim(title))>0), day TEXT NOT NULL,
 kind TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
 start_time TEXT, end_time TEXT, series_id TEXT, reminder_minutes INTEGER,
 setlist_id INTEGER REFERENCES setlists(id) ON DELETE SET NULL,
 repertoire_id TEXT REFERENCES practice_repertoires(id) ON DELETE SET NULL,
 status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','completed','cancelled'))
);
CREATE INDEX IF NOT EXISTS idx_events_day ON music_events(day);
CREATE TRIGGER IF NOT EXISTS event_repertoire_deleted BEFORE DELETE ON practice_repertoires BEGIN
 UPDATE music_events SET repertoire_id=NULL WHERE repertoire_id=OLD.id;
END;
`;
