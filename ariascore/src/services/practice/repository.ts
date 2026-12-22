import { randomUUID } from 'expo-crypto';
import { initDB, openDatabase } from '../../../utils/database';
import { daysBetween, planReview, reviewTarget } from './scheduler';
import { targetKey, validPracticeRange } from './target';
import { PRIORITY_RANK, legacyPriority, prioritySql } from './priority';
import type { Phase, Priority, Rating, ReviewOutcome, ReviewState, ReviewScheme } from './types';

export interface Score { id: number; title: string; uri: string; composer: string | null; page_count: number | null }
export interface Target {
  id: string; music_id: number; identity_key: string; label: string;
  start_page: number | null; end_page: number | null; parts_json: string;
  phase: Phase; difficulty: Rating | null; proficiency: Rating | null; priority: Priority;
  deadline_on: string | null; override_on: string | null; target_tempo: number | null;
  retention_interval_days: number | null; retention_due_on: string | null; last_reviewed_on: string | null;
  algorithm_version: string | null; archived: 0 | 1;
  title: string; uri: string; composer: string | null;
}
export interface Session {
  id: string; target_id: string | null; score_title: string; target_label: string;
  started_at: string; completed_at: string | null; active_seconds: number;
  status: 'paused' | 'running' | 'review' | 'completed' | 'cancelled';
  outcome: ReviewOutcome | null; achieved_tempo: number | null; notes: string;
  review_before_json: string | null; review_after_json: string | null;
}
export type ProfileFields = Pick<Target,'phase'|'difficulty'|'proficiency'|'priority'|'deadline_on'|'override_on'|'target_tempo'>;
export const defaultProfile: ProfileFields = {phase:'exploration',difficulty:null,proficiency:null,priority:'normal',deadline_on:null,override_on:null,target_tempo:null};

export function localToday(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
export function stateOf(t: Target): ReviewState {
  return {phase:t.phase,difficulty:t.difficulty,proficiency:t.proficiency,
    retentionIntervalDays:t.retention_interval_days,retentionDueOn:t.retention_due_on,lastReviewedOn:t.last_reviewed_on};
}
export function planning(t: Target, today = localToday()) {
  return planReview({today,state:stateOf(t),priority:t.priority,deadlineOn:t.deadline_on,overrideOn:t.override_on});
}
export const targetColumns = ['id','music_id','identity_key','label','start_page','end_page','parts_json','phase','difficulty','proficiency','priority','deadline_on','override_on','target_tempo','retention_interval_days','retention_due_on','last_reviewed_on','algorithm_version','archived'] as const;
export const targetProjection=(prefix='')=>targetColumns.map(c=>c==='priority'?prioritySql(prefix+'priority_level')+' AS priority':prefix+c).join(',');
const selectTargets = `SELECT ${targetProjection('t.')}, m.title, m.uri, mm.composer FROM practice_targets t
  JOIN music m ON m.id=t.music_id LEFT JOIN music_metadata mm ON mm.id=m.id`;
async function db() { await initDB(); return openDatabase(); }

export async function listScores() {
  return (await db()).getAllAsync<Score>(`SELECT m.id,m.title,m.uri,mm.composer,mm.page_count
    FROM music m LEFT JOIN music_metadata mm ON mm.id=m.id ORDER BY m.title COLLATE NOCASE`);
}
/** Count target identities, not repertoire memberships, excluding archived targets. */
export async function countActiveTargets(): Promise<number> {
  const row=await (await db()).getFirstAsync<{count:number}>(
    'SELECT COUNT(*) AS count FROM practice_targets t JOIN music m ON m.id=t.music_id WHERE t.archived=0'
  );
  return row?.count??0;
}
export async function listTargets() {
  return (await db()).getAllAsync<Target>(selectTargets+' ORDER BY m.title COLLATE NOCASE,t.label');
}
export async function getTarget(id: string) {
  return (await db()).getFirstAsync<Target>(selectTargets+' WHERE t.id=?',id);
}
export async function createTarget(score: Score, label: string, start: number | null, end: number | null, parts: string[] | null, verifiedPageCount?: number) {
  if (!label.trim()) throw new Error('Enter a target name.');
  if ((start === null)!==(end === null) || (start !== null && !validPracticeRange(start,end!,verifiedPageCount ?? score.page_count ?? 0))) {
    throw new Error('Enter a valid inclusive page range within this score.');
  }
  const key=targetKey({musicId:score.id,segmentId:start===null?null:`pages:${start}-${end}`,partIds:parts});
  const conn=await db();
  await conn.runAsync(`INSERT INTO practice_targets(id,music_id,identity_key,label,start_page,end_page,parts_json)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(identity_key) DO UPDATE SET archived=0`,
    randomUUID(),score.id,key,label.trim(),start,end,JSON.stringify(parts===null?null:[...new Set(parts)].sort()));
  const target=await conn.getFirstAsync<Target>(selectTargets+' WHERE t.identity_key=?',key);
  if (!target) throw new Error('Target could not be created.');
  return target;
}
export async function saveProfile(id: string, fields: ProfileFields) {
  for(const day of [fields.deadline_on, fields.override_on]) if(day!==null) daysBetween(day,day);
  if(fields.target_tempo!==null && !Number.isInteger(fields.target_tempo)) throw new Error('Tempo must be a whole number.');
  await (await db()).runAsync(`UPDATE practice_targets SET phase=?,difficulty=?,proficiency=?,priority=?,priority_level=?,deadline_on=?,override_on=?,target_tempo=? WHERE id=?`,
    fields.phase,fields.difficulty,fields.proficiency,legacyPriority(fields.priority),PRIORITY_RANK[fields.priority],fields.deadline_on,fields.override_on,fields.target_tempo,id);
}
export async function archiveTarget(id: string, archive: boolean) {
  const conn=await db();
  const result=await conn.runAsync(`UPDATE practice_targets SET archived=? WHERE id=? AND NOT EXISTS
    (SELECT 1 FROM practice_sessions WHERE target_id=? AND status IN ('paused','running','review'))`,archive?1:0,id,id);
  if (!result.changes) throw new Error('Finish or discard the pending session first.');
}
export async function pendingSession() {
  return (await db()).getFirstAsync<Session>(`SELECT * FROM practice_sessions WHERE status IN ('paused','running','review') LIMIT 1`);
}
export async function getSession(id: string) {
  return (await db()).getFirstAsync<Session>('SELECT * FROM practice_sessions WHERE id=?',id);
}
export async function history() {
  return (await db()).getAllAsync<Session>("SELECT * FROM practice_sessions WHERE status='completed' ORDER BY completed_at DESC");
}
export async function startSession(t: Target) {
  const conn=await db(); const id=randomUUID();
  await conn.withExclusiveTransactionAsync(async tx=>{
    if(await tx.getFirstAsync("SELECT id FROM practice_sessions WHERE status IN ('paused','running','review')")) throw new Error('Resume or discard your current practice session first.');
    const result=await tx.runAsync(`INSERT INTO practice_sessions(id,target_id,score_title,target_label,started_at,status)
      SELECT ?,t.id,m.title,t.label,?,'paused' FROM practice_targets t JOIN music m ON m.id=t.music_id WHERE t.id=? AND t.archived=0`,id,new Date().toISOString(),t.id);
    if(!result.changes) throw new Error('Target is no longer available.');
  });
  return id;
}
export async function resumeSession(id: string) {
  const result=await (await db()).runAsync("UPDATE practice_sessions SET status='running' WHERE id=? AND status='paused'",id);
  if(!result.changes) throw new Error('Session is not paused.');
}
export async function checkpoint(id: string, seconds: number, pause = false) {
  if(!Number.isSafeInteger(seconds)||seconds<0) throw new Error('Invalid duration.');
  await (await db()).runAsync(`UPDATE practice_sessions SET active_seconds=MAX(active_seconds,?),status=? WHERE id=? AND status='running'`,seconds,pause?'paused':'running',id);
}
export async function requestReview(id: string, seconds: number) {
  const result=await (await db()).runAsync("UPDATE practice_sessions SET active_seconds=MAX(active_seconds,?),status='review' WHERE id=? AND status IN ('running','paused')",seconds,id);
  if(!result.changes) throw new Error('Session is not available for review.');
}
export async function discardSession(id: string) {
  await (await db()).runAsync("UPDATE practice_sessions SET status='cancelled' WHERE id=? AND status IN ('paused','running','review')",id);
}
export async function completeSession(id: string, outcome: ReviewOutcome, notes: string, tempo: number|null, today=localToday(), override: string|null=null, scheme?: ReviewScheme) {
  if(override!==null) daysBetween(override,override);
  if(tempo!==null&&(!Number.isInteger(tempo)||tempo<20||tempo>400)) throw new Error('Tempo must be between 20 and 400 BPM.');
  const conn=await db();
  await conn.withExclusiveTransactionAsync(async tx=>{
    const session=await tx.getFirstAsync<Session>("SELECT * FROM practice_sessions WHERE id=? AND status='review'",id);
    if(!session?.target_id) throw new Error('Session is no longer available.');
    if(session.active_seconds<1) throw new Error('Practise before submitting a review.');
    const target=await tx.getFirstAsync<Target>(selectTargets+' WHERE t.id=?',session.target_id);
    if(!target) throw new Error('Target is no longer available.');
    const before=stateOf(target), after=reviewTarget({today,outcome,state:before,scheme});
    await tx.runAsync(`UPDATE practice_targets SET retention_interval_days=?,retention_due_on=?,last_reviewed_on=?,algorithm_version=?,override_on=? WHERE id=?`,
      after.retentionIntervalDays,after.retentionDueOn,after.lastReviewedOn,after.algorithmVersion,override,target.id);
    const result=await tx.runAsync(`UPDATE practice_sessions SET status='completed',completed_at=?,outcome=?,notes=?,achieved_tempo=?,review_before_json=?,review_after_json=?
       WHERE id=? AND status='review'`,new Date().toISOString(),outcome,notes.trim(),tempo,JSON.stringify(before),JSON.stringify(after),id);
    if(!result.changes) throw new Error('Review was already completed.');
  });
}
