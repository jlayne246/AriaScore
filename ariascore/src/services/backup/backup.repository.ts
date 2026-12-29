import { invalidateReminders } from "../notifications/invalidation";
import { snapshotPractice, restorePractice, validatePracticeBackup } from "../practice/backup";
import type { SQLiteDatabase } from "expo-sqlite";

import type {
  BackupBookmark,
  BackupDatabaseSnapshot,
  BackupLabel,
  BackupMusicLabel,
  BackupMusicSetting,
  BackupReaderSetting,
  BackupSetlist,
  BackupSetlistItem,
  BackupSetlistFolder,
  BackupSetlistFolderMembership,
  BackupSetlistProgress,
  BackupSetlistSetting,
  BackupSourceScore,
  AriaScoreLibraryBackup,
  PortableBackupScore,
  RestoreBackupResult,
  RestoreBackupWarning,
  RestoredScoreFile,
} from "./backup.types";
import { randomUUID } from "expo-crypto";

import { countAnnotations, validateAnnotationRecords } from "../annotations/annotationBackup";
import { withAnnotationReplacement } from "../annotations/annotationRepository";
import { clearCachedCatalogue } from "../../../utils/library/cache";
import { validateSetlistOrganisation } from "./backup.validation";
import { requireCloudDisconnected } from "../cloud/connectionGuard";
import { BackupError } from "./backup.errors";

interface UserVersionRow {
  user_version: number;
}

interface MusicUriRow {
  uri: string;
}

export interface RestoreLibraryOptions {
  library: AriaScoreLibraryBackup;

  restoredFiles: {
    files: RestoredScoreFile[];
    warnings: RestoreBackupWarning[];
  };

  mode: "replace";
}

export class BackupRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  public async createSnapshot(): Promise<BackupDatabaseSnapshot> {
    let snapshot: BackupDatabaseSnapshot | null = null;

    await this.db.withExclusiveTransactionAsync(async (transaction) => {
      const repository = new BackupRepository(transaction);
      const databaseSchemaVersion = await repository.getDatabaseSchemaVersion();
      const scores = await repository.getScores();
      const setlists = await repository.getSetlists();
      const setlistItems = await repository.getSetlistItems();
      const setlistProgress = await repository.getSetlistProgress();
      const setlistFolders = await repository.getSetlistFolders();
      const setlistFolderMemberships = await repository.getSetlistFolderMemberships();
      const bookmarks = await repository.getBookmarks();
      const labels = await repository.getLabels();
      const musicLabels = await repository.getMusicLabels();
      const readerSettings = await repository.getReaderSettings();
      const musicSettings = await repository.getMusicSettings();
      const setlistSettings = await repository.getSetlistSettings();

      snapshot = {
        practice: await snapshotPractice(transaction),
        databaseSchemaVersion,

        scores,

        setlists,
        setlistItems,
        setlistProgress,
        setlistFolders,
        setlistFolderMemberships,

        bookmarks,

        labels,
        musicLabels,

        readerSettings,
        musicSettings,
        setlistSettings,
      };
    });

    if (snapshot === null) {
      throw new Error(
        "The backup transaction completed without producing a database snapshot."
      );
    }

    return snapshot;
  }

  private async getDatabaseSchemaVersion(): Promise<number> {
    const row =
      await this.db.getFirstAsync<UserVersionRow>(
        "PRAGMA user_version"
      );

    return row?.user_version ?? 0;
  }

  private async getScores(): Promise<BackupSourceScore[]> {
    const rows = await this.db.getAllAsync<Omit<BackupSourceScore, "isFavourite"> & { isFavourite: number }>(`
      SELECT
        m.id AS id,
        m.title AS title,
        m.is_favourite AS isFavourite,
        m.uri AS sourceUri,
        m.original_filename AS originalFilename,

        mm.document_type AS documentType,
        mm.composer AS composer,
        mm.arranger AS arranger,
        mm.editor AS editor,
        mm.publisher AS publisher,
        mm.genre AS genre,
        mm.key_signature AS keySignature,
        mm.time_signature AS timeSignature,
        mm.page_count AS pageCount,

        m.created_at AS createdAt,
        m.updated_at AS updatedAt,
        m.last_opened_at AS lastOpenedAt

      FROM music m

      LEFT JOIN music_metadata mm
        ON mm.id = m.id

      ORDER BY m.id ASC
    `);
    return rows.map((row) => ({ ...row, isFavourite: row.isFavourite === 1 }));
  }

  private async getSetlists(): Promise<BackupSetlist[]> {
    return this.db.getAllAsync<BackupSetlist>(`
      SELECT
        id,
        name,
        description,
        notes,
        created_at AS createdAt,
        updated_at AS updatedAt,
        last_opened_at AS lastOpenedAt

      FROM setlists

      ORDER BY id ASC
    `);
  }

  private async getSetlistItems(): Promise<
    BackupSetlistItem[]
  > {
    return this.db.getAllAsync<BackupSetlistItem>(`
      SELECT
        id,
        music_id AS musicId,
        setlist_id AS setlistId,
        position,
        entry_title AS entryTitle,
        section_name AS sectionName,
        notes,
        start_page AS startPage,
        end_page AS endPage,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM music_setlists

      ORDER BY
        setlist_id ASC,
        position ASC,
        music_id ASC
    `);
  }

  private async getSetlistFolders(): Promise<BackupSetlistFolder[]> {
    return this.db.getAllAsync<BackupSetlistFolder>(`
      SELECT id, name, parent_id AS parentId,
        created_at AS createdAt, updated_at AS updatedAt
      FROM setlist_folders
      ORDER BY id
    `);
  }

  private async getSetlistFolderMemberships(): Promise<BackupSetlistFolderMembership[]> {
    return this.db.getAllAsync<BackupSetlistFolderMembership>(`
      SELECT folder_id AS folderId, setlist_id AS setlistId
      FROM setlist_folder_memberships
      ORDER BY folder_id, setlist_id
    `);
  }

  private async getSetlistProgress(): Promise<
    BackupSetlistProgress[]
  > {
    return this.db.getAllAsync<BackupSetlistProgress>(`
      SELECT
        setlist_id AS setlistId,
        setlist_entry_id AS setlistEntryId,
        page_number AS pageNumber,
        updated_at AS updatedAt
      FROM setlist_progress

      ORDER BY setlist_id ASC
    `);
  }

  private async getBookmarks(): Promise<
    BackupBookmark[]
  > {
    return this.db.getAllAsync<BackupBookmark>(`
      SELECT
        id,
        music_id AS musicId,
        page_number AS pageNumber,
        label,
        created_at AS createdAt

      FROM music_bookmarks

      ORDER BY
        music_id ASC,
        page_number ASC,
        id ASC
    `);
  }

  private async getLabels(): Promise<BackupLabel[]> {
    return this.db.getAllAsync<BackupLabel>(`
      SELECT
        id,
        name,
        colour

      FROM labels

      ORDER BY id ASC
    `);
  }

  private async getMusicLabels(): Promise<
    BackupMusicLabel[]
  > {
    return this.db.getAllAsync<BackupMusicLabel>(`
      SELECT
        music_id AS musicId,
        label_id AS labelId

      FROM music_labels

      ORDER BY
        music_id ASC,
        label_id ASC
    `);
  }

  private async getReaderSettings(): Promise<
    BackupReaderSetting[]
  > {
    return this.db.getAllAsync<BackupReaderSetting>(`
      SELECT
        key,
        value

      FROM reader_settings

      ORDER BY key ASC
    `);
  }

  private async getMusicSettings(): Promise<
    BackupMusicSetting[]
  > {
    return this.db.getAllAsync<BackupMusicSetting>(`
      SELECT
        music_id AS musicId,
        key,
        value

      FROM music_settings

      ORDER BY
        music_id ASC,
        key ASC
    `);
  }

  private async getSetlistSettings(): Promise<
    BackupSetlistSetting[]
  > {
    return this.db.getAllAsync<BackupSetlistSetting>(`
      SELECT
        setlist_id AS setlistId,
        key,
        value

      FROM setlist_settings

      ORDER BY
        setlist_id ASC,
        key ASC
    `);
  }

  public async restoreLibrary({
    library,
    restoredFiles,
    mode,
  }: RestoreLibraryOptions): Promise<RestoreBackupResult> {
    await requireCloudDisconnected();
    const folders = validateSetlistOrganisation(library);
    const libraryMusicIds = new Set(library.scores.map((score) => score.id));
    const restoredUriMap = new Map(
      restoredFiles.files
        .filter((file) => libraryMusicIds.has(file.musicId) && file.localUri)
        .map((file) => [file.musicId, file.localUri])
    );
    const restoredMusicIds = new Set(restoredUriMap.keys());
    const warnings = [...restoredFiles.warnings];

    const annotationRecords = validateAnnotationRecords(library.annotations).filter((record) => {
      if (restoredMusicIds.has(record.musicId)) return true;
      warnings.push({
        reason: "annotation-record-skipped",
        musicId: record.musicId,
        message: `Annotations for score ${record.musicId} were skipped because its score was not restored.`,
      });
      return false;
    });
    const annotationCounts = countAnnotations(annotationRecords);
    const token = randomUUID();
    let replacedFileUris: string[] = [];

    await withAnnotationReplacement(this.db, token, annotationRecords, async (stageAnnotations) => {
      await this.db.withExclusiveTransactionAsync(async (transaction) => {
        const repository = new BackupRepository(transaction);
        replacedFileUris = await repository.getCurrentMusicUris();
        if (mode === "replace") {
          await repository.clearRestorableData();
        }

        await repository.restoreScores(library.scores, restoredUriMap, warnings);
        await repository.restoreSetlists(library.setlists);
        await repository.restoreSetlistFolders(folders, library.setlistFolderMemberships);
        await repository.restoreSetlistItems(library.setlistItems, restoredMusicIds, warnings);
        await repository.restoreSetlistProgress(library.setlistProgress, warnings);
        await repository.restoreBookmarks(library.bookmarks, restoredMusicIds, warnings);
        await repository.restoreLabels(library.labels);
        await repository.restoreMusicLabels(library.musicLabels, restoredMusicIds, warnings);
        await repository.restoreReaderSettings(library.readerSettings);
        await repository.restoreMusicSettings(library.musicSettings, restoredMusicIds, warnings);
        await repository.restoreSetlistSettings(library.setlistSettings);
        validatePracticeBackup(library.practice,new Set(library.scores.map(s=>s.id)),new Set(library.setlists.map(s=>s.id)));
        await restorePractice(transaction,library.practice,restoredMusicIds);

        // The exclusive Expo connection has its own PRAGMA state.
        if (await transaction.getFirstAsync("PRAGMA foreign_key_check")) {
          throw new BackupError("The restored library contains invalid database relationships.");
        }
        await transaction.runAsync(
          `INSERT INTO backup_restore_commit (id, token) VALUES (1, ?)
           ON CONFLICT(id) DO UPDATE SET token = excluded.token`, token
        );
        await stageAnnotations();
      });
    });

    clearCachedCatalogue();
    await invalidateReminders();

    return {
      restoredScoreCount: restoredMusicIds.size,
      restoredAnnotatedScoreCount: annotationCounts.annotatedScoreCount,
      restoredAnnotationCount: annotationCounts.annotationCount,
      restoredFavouriteScoreCount: library.scores.filter(
        (score) => restoredMusicIds.has(score.id) && score.isFavourite
      ).length,
      omittedScoreCount: library.scores.length - restoredMusicIds.size,
      restoredSetlistCount: library.setlists.length,
      restoredSetlistFolderCount: folders.length,
      restoredSetlistFolderMembershipCount: library.setlistFolderMemberships.length,
      restoredBookmarkCount: library.bookmarks.filter(
        (bookmark) => restoredMusicIds.has(bookmark.musicId)
      ).length,
      restoredLabelCount: library.labels.length,
      warnings,
      replacedFileUris,
    };
  }

  private async clearRestorableData(): Promise<void> {
  await this.db.runAsync("DELETE FROM setlist_folder_memberships");

  // Deleting a parent first can promote its children into conflicting root names.
  while (await this.db.getFirstAsync("SELECT id FROM setlist_folders LIMIT 1")) {
    const { changes } = await this.db.runAsync(`
      DELETE FROM setlist_folders
      WHERE id NOT IN (
        SELECT parent_id FROM setlist_folders WHERE parent_id IS NOT NULL
      )
    `);
    if (changes === 0) {
      throw new BackupError("The current library contains a circular setlist folder hierarchy.");
    }
  }

  await this.db.runAsync("DELETE FROM music_events");
  await this.db.runAsync("DELETE FROM practice_routine_items");
  await this.db.runAsync("DELETE FROM practice_routines");
  await this.db.runAsync("DELETE FROM practice_activity_logs");
  await this.db.runAsync("DELETE FROM practice_repertoire_members");
  await this.db.runAsync("DELETE FROM practice_repertoires");
  await this.db.runAsync("DELETE FROM practice_sessions");
  await this.db.runAsync("DELETE FROM practice_targets");
  await this.db.runAsync(
    "DELETE FROM music_bookmarks"
  );

  await this.db.runAsync(
    "DELETE FROM setlist_progress"
  );

  await this.db.runAsync(
    "DELETE FROM setlist_settings"
  );

  await this.db.runAsync(
    "DELETE FROM music_settings"
  );

  await this.db.runAsync(
    "DELETE FROM music_labels"
  );

  await this.db.runAsync(
    "DELETE FROM music_setlists"
  );

  await this.db.runAsync(
    "DELETE FROM music_metadata"
  );

  await this.db.runAsync(
    "DELETE FROM reader_settings"
  );

  await this.db.runAsync(
    "DELETE FROM labels"
  );

  await this.db.runAsync(
    "DELETE FROM setlists"
  );

  await this.db.runAsync(
    "DELETE FROM music"
  );
}

  private async restoreScores(
  scores: PortableBackupScore[],
  restoredPdfUris: Map<number, string>,
  warnings: RestoreBackupWarning[]
): Promise<void> {
  for (const score of scores) {
    const localUri =
      restoredPdfUris.get(score.id);

    if (!localUri) {
      warnings.push({
        reason: "related-record-skipped",
        musicId: score.id,
        message:
          `The database record for "${score.title}" was skipped because its PDF was not restored.`,
      });

      continue;
    }

    await this.db.runAsync(
      `
        INSERT INTO music (
          id,
          title,
          uri,
          original_filename,
          is_favourite,
          created_at,
          updated_at,
          last_opened_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        score.id,
        score.title,
        localUri,
        score.originalFilename ??
          score.storedFileName ??
          `${score.id}.pdf`,
        score.isFavourite ? 1 : 0,
        score.createdAt,
        score.updatedAt,
        score.lastOpenedAt,
      ]
    );

    await this.db.runAsync(
      `
        INSERT INTO music_metadata (
          id,
          title,
          document_type,
          composer,
          arranger,
          editor,
          publisher,
          genre,
          key_signature,
          time_signature,
          page_count,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        score.id,
        score.title,
        score.documentType ?? "Single Work",
        score.composer,
        score.arranger,
        score.editor,
        score.publisher,
        score.genre,
        score.keySignature,
        score.timeSignature,
        score.pageCount,
        score.createdAt,
        score.updatedAt,
      ]
    );
  }
}

private async restoreSetlists(
  setlists: BackupSetlist[]
): Promise<void> {
  for (const setlist of setlists) {
    await this.db.runAsync(
      `
        INSERT INTO setlists (
          id,
          name,
          description,
          notes,
          created_at,
          updated_at,
          last_opened_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        setlist.id,
        setlist.name,
        setlist.description,
        setlist.notes,
        setlist.createdAt,
        setlist.updatedAt,
        setlist.lastOpenedAt,
      ]
    );
  }
}

private async restoreSetlistFolders(
  folders: BackupSetlistFolder[],
  memberships: BackupSetlistFolderMembership[]
): Promise<void> {
  for (const folder of folders) {
    await this.db.runAsync(
      `INSERT INTO setlist_folders (id, name, parent_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      [folder.id, folder.name, folder.parentId, folder.createdAt, folder.updatedAt]
    );
  }
  for (const membership of memberships) {
    await this.db.runAsync(
      "INSERT INTO setlist_folder_memberships (folder_id, setlist_id) VALUES (?, ?)",
      [membership.folderId, membership.setlistId]
    );
  }
}

private async restoreSetlistItems(
  items: BackupSetlistItem[],
  restoredMusicIds: Set<number>,
  warnings: RestoreBackupWarning[]
): Promise<void> {
  for (const item of items) {
    if (!restoredMusicIds.has(item.musicId)) {
      warnings.push({
        reason: "related-record-skipped",
        musicId: item.musicId,
        message:
          `A setlist item was skipped because music ${item.musicId} was not restored.`,
      });

      continue;
    }

    await this.db.runAsync(
      `
        INSERT INTO music_setlists (
          id,
          music_id,
          setlist_id,
          position,
          entry_title,
          section_name,
          notes,
          start_page,
          end_page,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        item.id,
        item.musicId,
        item.setlistId,
        item.position,
        item.entryTitle,
        item.sectionName ?? null,
        item.notes,
        item.startPage,
        item.endPage,
        item.createdAt,
        item.updatedAt,
      ]
    );
  }
}

private async restoreSetlistProgress(
  progressRows: BackupSetlistProgress[],
  warnings: RestoreBackupWarning[]
): Promise<void> {
  const restoredEntries =
    await this.db.getAllAsync<{
      id: number;
      setlistId: number;
    }>(`
      SELECT
        id,
        setlist_id AS setlistId
      FROM music_setlists
    `);

  const restoredEntryKeys =
    new Set(
      restoredEntries.map(
        entry =>
          `${entry.setlistId}:${entry.id}`
      )
    );

  for (const progress of progressRows) {
    const entryKey =
      `${progress.setlistId}:${progress.setlistEntryId}`;

    if (
      !restoredEntryKeys.has(entryKey)
    ) {
      warnings.push({
        reason:
          "related-record-skipped",

        message:
          `Setlist progress was skipped because setlist entry ${progress.setlistEntryId} was not restored for setlist ${progress.setlistId}.`,
      });

      continue;
    }

    await this.db.runAsync(
      `
        INSERT INTO setlist_progress (
          setlist_id,
          setlist_entry_id,
          page_number,
          updated_at
        )
        VALUES (?, ?, ?, ?)
      `,
      [
        progress.setlistId,
        progress.setlistEntryId,
        progress.pageNumber,
        progress.updatedAt,
      ]
    );
  }
}

private async restoreBookmarks(
  bookmarks: BackupBookmark[],
  restoredMusicIds: Set<number>,
  warnings: RestoreBackupWarning[]
): Promise<void> {
  for (const bookmark of bookmarks) {
    if (!restoredMusicIds.has(bookmark.musicId)) {
      warnings.push({
        reason: "related-record-skipped",
        musicId: bookmark.musicId,
        message:
          `Bookmark ${bookmark.id} was skipped because its music record was not restored.`,
      });

      continue;
    }

    await this.db.runAsync(
      `
        INSERT INTO music_bookmarks (
          id,
          music_id,
          page_number,
          label,
          created_at
        )
        VALUES (?, ?, ?, ?, ?)
      `,
      [
        bookmark.id,
        bookmark.musicId,
        bookmark.pageNumber,
        bookmark.label,
        bookmark.createdAt,
      ]
    );
  }
}

private async restoreLabels(
  labels: BackupLabel[]
): Promise<void> {
  for (const label of labels) {
    await this.db.runAsync(
      `
        INSERT INTO labels (
          id,
          name,
          colour
        )
        VALUES (?, ?, ?)
      `,
      [
        label.id,
        label.name,
        label.colour,
      ]
    );
  }
}

private async restoreMusicLabels(
  relations: BackupMusicLabel[],
  restoredMusicIds: Set<number>,
  warnings: RestoreBackupWarning[]
): Promise<void> {
  for (const relation of relations) {
    if (!restoredMusicIds.has(relation.musicId)) {
      warnings.push({
        reason: "related-record-skipped",
        musicId: relation.musicId,
        message:
          `A label assignment was skipped because music ${relation.musicId} was not restored.`,
      });

      continue;
    }

    await this.db.runAsync(
      `
        INSERT INTO music_labels (
          music_id,
          label_id
        )
        VALUES (?, ?)
      `,
      [
        relation.musicId,
        relation.labelId,
      ]
    );
  }
}

private async restoreReaderSettings(
  settings: BackupReaderSetting[]
): Promise<void> {
  for (const setting of settings) {
    await this.db.runAsync(
      `
        INSERT INTO reader_settings (
          key,
          value
        )
        VALUES (?, ?)
      `,
      [
        setting.key,
        setting.value,
      ]
    );
  }
}

private async restoreMusicSettings(
  settings: BackupMusicSetting[],
  restoredMusicIds: Set<number>,
  warnings: RestoreBackupWarning[]
): Promise<void> {
  for (const setting of settings) {
    if (!restoredMusicIds.has(setting.musicId)) {
      warnings.push({
        reason: "related-record-skipped",
        musicId: setting.musicId,
        message:
          `A music setting was skipped because music ${setting.musicId} was not restored.`,
      });

      continue;
    }

    await this.db.runAsync(
      `
        INSERT INTO music_settings (
          music_id,
          key,
          value
        )
        VALUES (?, ?, ?)
      `,
      [
        setting.musicId,
        setting.key,
        setting.value,
      ]
    );
  }
}

private async restoreSetlistSettings(
  settings: BackupSetlistSetting[]
): Promise<void> {
  for (const setting of settings) {
    await this.db.runAsync(
      `
        INSERT INTO setlist_settings (
          setlist_id,
          key,
          value
        )
        VALUES (?, ?, ?)
      `,
      [
        setting.setlistId,
        setting.key,
        setting.value,
      ]
    );
  }
}

public async getCurrentMusicUris(): Promise<string[]> {
  const rows =
    await this.db.getAllAsync<MusicUriRow>(`
      SELECT uri
      FROM music
      WHERE uri IS NOT NULL
        AND trim(uri) <> ''
    `);

  return rows.map((row) => row.uri);
}
}