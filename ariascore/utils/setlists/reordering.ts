/** Apply a complete order by entry ID, preserving current entry data (including notes). */
export function applyEntryOrder<T extends { id: number; position: number }>(
  entries: T[],
  ids: readonly number[],
): T[] | null {
  if (entries.length !== ids.length || new Set(ids).size !== ids.length) return null;
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const ordered: T[] = [];
  for (const [index, id] of ids.entries()) {
    const entry = byId.get(id);
    if (!entry) return null;
    ordered.push(entry.position === index + 1 ? entry : { ...entry, position: index + 1 });
  }
  return ordered;
}

/** Keep the latest drop responsive while saving only one database order at a time. */
export function createSetlistOrderWriter(
  save: (ids: number[]) => Promise<void>,
  onFailure: (confirmed: readonly number[], error: unknown) => void,
) {
  let pending: number[] | null = null;
  let running: Promise<void> | null = null;

  const enqueue = (ids: readonly number[], previous: readonly number[]) => {
    pending = [...ids];
    if (running) return running;
    let confirmed = [...previous];
    // Defer the drain so running is assigned before any save can complete.
    running = Promise.resolve().then(async () => {
      try {
        while (pending) {
          const next = pending;
          pending = null;
          try {
            await save(next);
            confirmed = next;
          } catch (error) {
            // A later drop is a complete order and can still be saved.
            if (!pending) onFailure(confirmed, error);
          }
        }
      } finally {
        running = null;
      }
    });
    return running;
  };

  return {
    enqueue,
    wait: () => running ?? Promise.resolve(),
    isSaving: () => running !== null,
  };
}
