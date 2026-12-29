import { BackupError } from "./backup.errors";
import type { AriaScoreLibraryBackup, BackupSetlistFolder } from "./backup.types";

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isNullableText(value: unknown): boolean {
  return value === null || typeof value === "string";
}

export function validateSetlistOrganisation(library: AriaScoreLibraryBackup): BackupSetlistFolder[] {
  if (!Array.isArray(library.setlistFolders) || !Array.isArray(library.setlistFolderMemberships)) {
    throw new BackupError("The backup is missing its setlist folder collections.");
  }

  const setlistIds = new Set<number>();
  for (const setlist of library.setlists) {
    if (!setlist || !isId(setlist.id) || setlistIds.has(setlist.id) || !isNullableText(setlist.notes)) {
      throw new BackupError("The backup contains invalid or duplicate setlist records.");
    }
    setlistIds.add(setlist.id);
  }

  const entryIds = new Set<number>();
  for (const entry of library.setlistItems) {
    if (!entry || !isId(entry.id) || entryIds.has(entry.id) || !isNullableText(entry.notes) ||
        (entry.sectionName != null && (typeof entry.sectionName !== "string" || !entry.sectionName.trim() || entry.sectionName.length > 100))) {
      throw new BackupError("The backup contains invalid or duplicate setlist entry records.");
    }
    entryIds.add(entry.id);
  }

  const folders = new Map<number, BackupSetlistFolder>();
  const siblingNames = new Set<string>();
  for (const folder of library.setlistFolders) {
    if (!folder || !isId(folder.id) || folders.has(folder.id) ||
        typeof folder.name !== "string" || !folder.name.trim() || folder.name.includes("\0") ||
        (folder.parentId !== null && !isId(folder.parentId)) ||
        !isNullableText(folder.createdAt) || !isNullableText(folder.updatedAt)) {
      throw new BackupError("The backup contains an invalid or duplicate setlist folder record.");
    }

    // SQLite NOCASE folds ASCII letters only.
    const name = folder.name.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
    const nameKey = JSON.stringify([folder.parentId, name]);
    if (siblingNames.has(nameKey)) {
      throw new BackupError("The backup contains duplicate setlist folder names under the same parent.");
    }
    siblingNames.add(nameKey);
    folders.set(folder.id, folder);
  }

  const ordered: BackupSetlistFolder[] = [];
  const orderedIds = new Set<number>();
  for (const folder of folders.values()) {
    const path = new Map<number, BackupSetlistFolder>();
    let id: number | null = folder.id;
    while (id !== null && !orderedIds.has(id)) {
      if (path.has(id)) {
        throw new BackupError("The backup contains a circular setlist folder hierarchy.");
      }
      const ancestor = folders.get(id);
      if (!ancestor) {
        throw new BackupError("A setlist folder refers to a missing parent.");
      }
      path.set(id, ancestor);
      id = ancestor.parentId;
    }
    for (const ancestor of [...path.values()].reverse()) {
      ordered.push(ancestor);
      orderedIds.add(ancestor.id);
    }
  }

  const membershipKeys = new Set<string>();
  for (const membership of library.setlistFolderMemberships) {
    if (!membership || !folders.has(membership.folderId) || !setlistIds.has(membership.setlistId)) {
      throw new BackupError("A setlist folder membership refers to a missing folder or setlist.");
    }
    const key = `${membership.folderId}:${membership.setlistId}`;
    if (membershipKeys.has(key)) {
      throw new BackupError("The backup contains duplicate setlist folder memberships.");
    }
    membershipKeys.add(key);
  }
  return ordered;
}
