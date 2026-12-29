import type { SetlistEntry } from "../../types";

type SectionEntry = Pick<SetlistEntry, "id" | "section_name">;
export interface SetlistSection<T> { key: string; name: string | null; entries: T[] }

export const sectionName = (entry: SectionEntry): string | null => entry.section_name?.trim() || null;

export function sectionGroups<T extends SectionEntry>(entries: readonly T[]): SetlistSection<T>[] {
  const groups: SetlistSection<T>[] = [];
  for (const entry of entries) {
    const name = sectionName(entry);
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.entries.push(entry);
    else groups.push({ key: name ? "section:" + name + ":" + entry.id : "unsectioned:" + entry.id, name, entries: [entry] });
  }
  return groups;
}

/** Named sections are contiguous. Moving a score to an existing section appends
 * it there; a new section starts at the selected score (after its old section
 * if necessary). No other score changes relative order. */
export function assignSection<T extends SectionEntry>(entries: readonly T[], entryId: number, rawName: string | null): T[] {
  const name = rawName?.trim() || null;
  if (name && name.length > 100) throw Error("Section names can be at most 100 characters.");
  const index = entries.findIndex(e => e.id === entryId);
  if (index < 0) throw Error("Score entry unavailable.");
  const entry = entries[index];
  const existing = name ? entries.find(e => sectionName(e)?.toLowerCase() === name.toLowerCase()) : undefined;
  const target = existing ? sectionName(existing) : name;
  if (sectionName(entry) === target) return [...entries];
  const remaining = entries.filter(e => e.id !== entryId);
  const moved = { ...entry, section_name: target };
  let insert = index;
  if (existing) {
    insert = remaining.map(sectionName).lastIndexOf(target) + 1;
  } else {
    const original = sectionName(entry);
    // Do not split the named section the score came from.
    if (original) while (insert < remaining.length && sectionName(remaining[insert]) === original) insert++;
  }
  return [...remaining.slice(0, insert), moved, ...remaining.slice(insert)];
}

export function renameSection<T extends SectionEntry>(entries: readonly T[], oldName: string, rawName: string | null): T[] {
  const name = rawName?.trim() || null;
  if (name && name.length > 100) throw Error("Section names can be at most 100 characters.");
  if (name && entries.some(e => sectionName(e) !== oldName && sectionName(e)?.toLowerCase() === name.toLowerCase())) throw Error("A section with that name already exists.");
  return entries.map(e => sectionName(e) === oldName ? { ...e, section_name: name } : e);
}

export function moveSection<T extends SectionEntry>(entries: readonly T[], key: string, direction: -1 | 1): T[] {
  const groups = sectionGroups(entries);
  const index = groups.findIndex(g => g.key === key), next = index + direction;
  if (index < 0 || next < 0 || next >= groups.length) return [...entries];
  [groups[index], groups[next]] = [groups[next], groups[index]];
  return groups.flatMap(g => g.entries);
}

/** Dragging within a group preserves section assignment. Moving between groups
 * is explicit, so a drag cannot accidentally split a programme section. */
export function sameSectionSlots<T extends SectionEntry>(previous: readonly T[], next: readonly T[]): boolean {
  return previous.length === next.length && previous.every((e, i) => sectionName(e) === sectionName(next[i]));
}

/** Create one section from selected entries, in performance order, without
 * modifying unselected entries' relative order or silently merging sections. */
export function createSection<T extends SectionEntry>(entries: readonly T[], entryIds: readonly number[], rawName: string): T[] {
  const name = rawName.trim();
  if (!name || name.length > 100) throw Error("Enter a section name of up to 100 characters.");
  if (entries.some(e => sectionName(e)?.toLowerCase() === name.toLowerCase())) throw Error("A section with that name already exists.");
  const selected = new Set(entryIds);
  const ordered = entries.filter(e => selected.has(e.id));
  if (!ordered.length || ordered.length !== selected.size) throw Error("Select at least one available score.");
  return ordered.reduce<T[]>((result, entry) => assignSection(result, entry.id, name), [...entries]);
}
