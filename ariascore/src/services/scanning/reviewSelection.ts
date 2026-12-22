// Keep a stable page ID when reordering or switching layouts; after deletion,
// select the following page, or the previous one if the last was removed.
export function selectedReviewIndex<T extends {id:string}>(pages: T[], selectedId: string | null): number {
  if (!pages.length) return -1;
  const index = pages.findIndex(page=>page.id===selectedId);
  return index < 0 ? 0 : index;
}
export function selectionAfterRemoval<T extends {id:string}>(pages: T[], selectedId: string | null, removedId: string): string | null {
  const remaining = pages.filter(page=>page.id!==removedId);
  if (!remaining.length) return null;
  if (selectedId && selectedId!==removedId && remaining.some(page=>page.id===selectedId)) return selectedId;
  const index = pages.findIndex(page=>page.id===removedId);
  return remaining[Math.min(Math.max(0,index),remaining.length-1)].id;
}

// Preserve the selected slot and stable ID; do not remove the old source until
// the caller has successfully inspected and validated the replacement.
export function replaceReviewPage<T extends {id:string}>(pages:T[], id:string, replacement:T):T[] {
  if (!pages.some(page=>page.id===id)) throw new Error("Page is no longer available.");
  return pages.map(page=>page.id===id?{...replacement,id}:page);
}
