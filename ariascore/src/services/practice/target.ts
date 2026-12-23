import type { TargetIdentity } from './types';

/** An order-independent identity for exact target matching, not a display label. */
export function targetKey(target: TargetIdentity): string {
  if (!Number.isSafeInteger(target.musicId) || target.musicId <= 0) {
    throw new Error('Invalid music ID');
  }
  if (target.segmentId !== null && !target.segmentId.trim()) {
    throw new Error('Invalid segment ID');
  }
  let parts: string[] | null = null;
  if (target.partIds !== null) {
    if (!target.partIds.length || target.partIds.some(id => !id.trim())) {
      throw new Error('Explicit part sets must be nonempty');
    }
    parts = [...new Set(target.partIds)].sort();
  }
  return JSON.stringify([target.musicId, target.segmentId, parts]);
}

/** Page ranges are inclusive and one-based, like the reader UI. */
export function validPracticeRange(start: number, end: number, pages: number): boolean {
  return [start, end, pages].every(Number.isSafeInteger)
    && start >= 1 && end >= start && end <= pages;
}

/** Whole-score identity is independent of a user-facing name or archive state. */
export function partitionScoreTargets<T extends { music_id: number; identity_key: string }>(targets: readonly T[]) {
  const whole: T[] = [];
  const subTargets: T[] = [];
  for (const target of targets) {
    const key = targetKey({musicId:target.music_id,segmentId:null,partIds:null});
    (target.identity_key===key?whole:subTargets).push(target);
  }
  return {whole,subTargets};
}

/** A blank end page means a single-page excerpt; all values use PDF page numbers. */
export function parsePracticeExcerptRange(from: string, to: string, pageCount: number): {start:number;end:number} {
  const first=from.trim(), last=to.trim()||first;
  if(!/^\d+$/.test(first)||!/^\d+$/.test(last))
    throw new Error('Enter whole page numbers for the excerpt.');
  const start=Number(first),end=Number(last);
  if(!validPracticeRange(start,end,pageCount))
    throw new Error('Choose an inclusive page range within this score.');
  return {start,end};
}
