import AsyncStorage from "@react-native-async-storage/async-storage";

import type { BackupSummary } from "./backup.types";

const LAST_BACKUP_KEY =
  "ariascore:backup:last-successful";

export async function getLastBackupSummary():
  Promise<BackupSummary | null> {
  const value =
    await AsyncStorage.getItem(
      LAST_BACKUP_KEY
    );

  if (!value) {
    return null;
  }

  try {
    const parsed =
      JSON.parse(value) as BackupSummary;

    if (
      !parsed ||
      typeof parsed.createdAt !== "string" ||
      typeof parsed.scoreCount !== "number" ||
      typeof parsed.setlistCount !== "number" ||
      typeof parsed.bookmarkCount !== "number" ||
      typeof parsed.fileName !== "string"
    ) {
      return null;
    }

    // Older summaries have no coverage counts. Keep their original display.
    const coverageCounts = [
      parsed.annotatedScoreCount, parsed.annotationCount, parsed.favouriteScoreCount,
    ];
    if (!coverageCounts.every((count) =>
      typeof count === "number" && Number.isSafeInteger(count) && count >= 0
    )) {
      delete parsed.annotatedScoreCount;
      delete parsed.annotationCount;
      delete parsed.favouriteScoreCount;
    }
    const folderCounts = [parsed.setlistFolderCount, parsed.setlistFolderMembershipCount];
    if (!folderCounts.every((count) =>
      typeof count === "number" && Number.isSafeInteger(count) && count >= 0
    )) {
      delete parsed.setlistFolderCount;
      delete parsed.setlistFolderMembershipCount;
    }
    return parsed;
  } catch (error) {
    console.warn(
      "[Backup] Could not parse last backup summary:",
      error
    );

    return null;
  }
}

export async function saveLastBackupSummary(
  summary: BackupSummary
): Promise<void> {
  await AsyncStorage.setItem(
    LAST_BACKUP_KEY,
    JSON.stringify(summary)
  );
}

export async function clearLastBackupSummary():
  Promise<void> {
  await AsyncStorage.removeItem(
    LAST_BACKUP_KEY
  );
}