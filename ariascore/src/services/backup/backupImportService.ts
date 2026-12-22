import { validatePracticeBackup } from "../practice/backup";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { unzip } from "react-native-zip-archive";

import { migrateLegacyScoreAudio } from "../audio/scoreAudio";
import { migrateLegacyMusicPreferences } from "../audio/preferences";
import { stageScoreAudio } from "./backup.audio";
import { validateAnnotationRecords } from "../annotations/annotationBackup";
import { validateSetlistOrganisation } from "./backup.validation";
import { BackupError } from "./backup.errors";
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  SETLIST_BACKUP_FORMAT_VERSION,
  LEGACY_BACKUP_FORMAT_VERSION,
  PREVIOUS_BACKUP_FORMAT_VERSION,
  type AriaScoreBackupManifest,
  type AriaScoreLibraryBackup,
  type PortableBackupScore,
  type RestoredScoreFile,
  type RestoreBackupOptions,
  type RestoreBackupResult,
  type RestoreBackupWarning,
} from "./backup.types";
import { BackupRepository } from "./backup.repository";
import {
  ensureDirectory,
  joinUri,
  requireCacheDirectory,
  toNativePath,
} from "./backup.files";

export class BackupImportService {
  constructor(
    private readonly repository: BackupRepository
  ) {}

  public async pickAndRestoreBackup(
    options: RestoreBackupOptions = {
      mode: "replace",
    }
  ): Promise<RestoreBackupResult | null> {
    const result =
      await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: false,
        copyToCacheDirectory: true,
      });

    if (result.canceled) {
      return null;
    }

    const selectedFile = result.assets[0];

    if (!selectedFile) {
      throw new BackupError(
        "No backup file was selected."
      );
    }

    const lowerName =
        selectedFile.name.toLowerCase();

    const hasExpectedExtension =
        lowerName.endsWith(".ariascore") ||
        lowerName.endsWith(".ariascore.zip") ||
        lowerName.endsWith(".zip");

    if (!hasExpectedExtension) {
        console.warn(
            `[Backup] Selected file has an unexpected extension: ${selectedFile.name}`
        );
    }

    return this.restoreBackup(
      selectedFile.uri,
      options
    );
  }

  public async restoreBackup(
    archiveUri: string,
    options: RestoreBackupOptions
  ): Promise<RestoreBackupResult | null> {
    const cacheDirectory = requireCacheDirectory();

    const operationId =
      `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 10)}`;

    const extractionDirectoryUri = joinUri(
      cacheDirectory,
      `ariascore-restore-${operationId}`
    );

    const stagedFiles: RestoredScoreFile[] = [];
    const stagedAudio:string[]=[];
    let libraryRestoreStarted = false;

    try {
      await ensureDirectory(
        extractionDirectoryUri
      );

      await unzip(
        toNativePath(archiveUri),
        toNativePath(extractionDirectoryUri)
      );

      const manifestUri = joinUri(
        extractionDirectoryUri,
        "manifest.json"
      );

      const manifest =
        await this.readJsonFile<AriaScoreBackupManifest>(
          manifestUri
        );

      this.validateManifest(manifest);

      if (
        options.mode === "replace" &&
        !manifest.complete
      ) {
        throw new BackupError(
            "This backup is incomplete and cannot replace the current library."
        );
      }

      const libraryUri = joinUri(
        extractionDirectoryUri,
        manifest.contents.libraryFile
      );

      const library =
        await this.readJsonFile<AriaScoreLibraryBackup>(
          libraryUri
        );

      this.validateLibrary(library, manifest.formatVersion);
      const warnings: RestoreBackupWarning[] = [];

      if (manifest.formatVersion === LEGACY_BACKUP_FORMAT_VERSION || manifest.formatVersion === PREVIOUS_BACKUP_FORMAT_VERSION) {
        if (!options.confirmLegacyRestore) {
          throw new BackupError(`This version ${manifest.formatVersion} backup predates setlist folders and notes. Confirm before replacing the current library.`);
        }
        if (!await options.confirmLegacyRestore(manifest.formatVersion)) return null;
        warnings.push({
          reason: "legacy-setlist-organisation-unavailable",
          message: "This backup predates setlist folders and notes. Those fields were cleared during replacement.",
        });
        if (manifest.formatVersion === LEGACY_BACKUP_FORMAT_VERSION) {
          warnings.push({
            reason: "legacy-annotations-unavailable",
            message: "This version 2 backup contained no annotation data. Previous annotations were replaced.",
          });
        }
      }

      for (const musicId of manifest.orphanedAnnotationMusicIds ?? []) {
        warnings.push({
          reason: "orphaned-annotations-omitted",
          musicId,
          message: `The backup omitted annotations for score ${musicId} because the source library did not contain that score.`,
        });
      }

      const pdfWarnings = await this.restoreScoreFiles(
        library.scores,
        extractionDirectoryUri,
        manifest,
        stagedFiles
      );

      if (pdfWarnings.length > 0) {
        const unavailableIds = new Set(pdfWarnings.map((warning) => warning.musicId));
        const skippedAnnotations = library.annotations.filter(
          (record) => unavailableIds.has(record.musicId)
        ).length;
        const annotationMessage = skippedAnnotations > 0
          ? ` Annotation records for ${skippedAnnotations} score(s) could not be restored.`
          : "";
        throw new BackupError(
          `${pdfWarnings[0].message}${annotationMessage} Your existing library was not changed.`
        );
      }

      await migrateLegacyScoreAudio();
      await migrateLegacyMusicPreferences();
      await stageScoreAudio(library,extractionDirectoryUri,stagedAudio);
      libraryRestoreStarted = true;
      const result = await this.repository.restoreLibrary({
        library,
        restoredFiles: { files: stagedFiles, warnings },
        mode: options.mode,
      });

      await this.deleteReplacedManagedFiles(
        result.replacedFileUris,
        new Set(stagedFiles.map((file) => file.localUri))
      );

      return result;
    } catch (error) {
      // If a native transaction reports an ambiguous failure, keep every PDF
      // the current library references. Preserve staged files if that check fails.
      if (!libraryRestoreStarted) {
        await this.deleteRestoredFiles(stagedFiles);
        await Promise.all(stagedAudio.map(uri=>FileSystem.deleteAsync(uri,{idempotent:true}).catch(()=>{})));
      } else {
        await this.repository.getCurrentMusicUris().then(
          (uris) => {
            const referenced = new Set(uris);
            return this.deleteRestoredFiles(stagedFiles.filter((file) => !referenced.has(file.localUri)));
          },
          (cleanupError) => console.warn("[Backup] Staged PDFs were retained:", cleanupError)
        );
      }
      if (error instanceof BackupError) {
        throw error;
      }

      throw new BackupError(
        error instanceof Error ? error.message : "AriaScore could not restore the selected backup.",
        error
      );
    } finally {
      await FileSystem.deleteAsync(
        extractionDirectoryUri,
        {
          idempotent: true,
        }
      ).catch((error) => {
        console.warn(
          "[Backup] Could not remove restore workspace:",
          error
        );
      });
    }
  }

  private async readJsonFile<T>(
    uri: string
  ): Promise<T> {
    const info =
      await FileSystem.getInfoAsync(uri);

    if (!info.exists) {
      throw new BackupError(
        `The backup is missing ${this.getFilename(uri)}.`
      );
    }

    const content =
      await FileSystem.readAsStringAsync(
        uri,
        {
          encoding:
            FileSystem.EncodingType.UTF8,
        }
      );

    try {
      return JSON.parse(content) as T;
    } catch (error) {
      throw new BackupError(
        `${this.getFilename(uri)} contains invalid JSON.`,
        error
      );
    }
  }

  private validateManifest(
    manifest: AriaScoreBackupManifest
  ): void {
    if (manifest?.format !== BACKUP_FORMAT) {
      throw new BackupError(
        "The selected archive is not an AriaScore backup."
      );
    }

    if (
      manifest.formatVersion !== BACKUP_FORMAT_VERSION &&
      manifest.formatVersion !== SETLIST_BACKUP_FORMAT_VERSION &&
      manifest.formatVersion !== PREVIOUS_BACKUP_FORMAT_VERSION &&
      manifest.formatVersion !== LEGACY_BACKUP_FORMAT_VERSION
    ) {
      throw new BackupError(
        "This backup uses an incompatible AriaScore backup format."
      );
    }

    if (
      manifest.contents?.libraryFile !== "library.json" ||
      manifest.contents?.scoresDirectory !== "scores" ||
      typeof manifest.complete !== "boolean" ||
      (manifest.orphanedAnnotationMusicIds !== undefined &&
        (!Array.isArray(manifest.orphanedAnnotationMusicIds) ||
          !manifest.orphanedAnnotationMusicIds.every((id) => Number.isSafeInteger(id) && id > 0)))
    ) {
      throw new BackupError(
        "The backup manifest does not describe its contents correctly."
      );
    }
  }

  private validateLibrary(
    library: AriaScoreLibraryBackup,
    version: AriaScoreBackupManifest["formatVersion"]
  ): void {
    const requiredCollections: Array<
      keyof AriaScoreLibraryBackup
    > = [
      "scores",
      "setlists",
      "setlistItems",
      "setlistProgress",
      "bookmarks",
      "labels",
      "musicLabels",
      "readerSettings",
      "musicSettings",
      "setlistSettings",
    ];

    for (const key of requiredCollections) {
      if (!Array.isArray(library?.[key])) {
        throw new BackupError(
          `The backup contains an invalid ${key} collection.`
        );
      }
    }

    const musicIds = new Set<number>();
    const pdfNames = new Set<string>();
    for (const score of library.scores) {
      if (!score || !Number.isSafeInteger(score.id) || score.id <= 0 || musicIds.has(score.id) ||
          typeof score.title !== "string" || typeof score.fileIncluded !== "boolean" ||
          (score.fileIncluded && (
            typeof score.storedFileName !== "string" ||
            !/^[a-z0-9_-]+\.pdf$/i.test(score.storedFileName) ||
            pdfNames.has(score.storedFileName.toLowerCase())
          ))) {
        throw new BackupError("The backup contains an invalid or duplicated score record.");
      }
      musicIds.add(score.id);
      if (score.fileIncluded && score.storedFileName) {
        pdfNames.add(score.storedFileName.toLowerCase());
      }

      if (version === LEGACY_BACKUP_FORMAT_VERSION) {
        score.isFavourite = score.isFavourite === true;
      } else if (typeof score.isFavourite !== "boolean") {
        throw new BackupError(`Score ${score.id} has invalid favourite status.`);
      }
    }

    library.annotations = version === LEGACY_BACKUP_FORMAT_VERSION
      ? []
      : validateAnnotationRecords(library.annotations, version === BACKUP_FORMAT_VERSION);
    if (version < SETLIST_BACKUP_FORMAT_VERSION) {
      library.setlistFolders = [];
      library.setlistFolderMemberships = [];
      library.setlists = library.setlists.map((setlist) => ({ ...setlist, notes: null }));
      library.setlistItems = library.setlistItems.map((item) => ({ ...item, notes: null }));
    }
    validatePracticeBackup(library.practice,musicIds,new Set(library.setlists.map(s=>s.id)));
    validateSetlistOrganisation(library);
    this.validateRelations(library);
  }

  private async restoreScoreFiles(
    scores: PortableBackupScore[],
    extractionDirectoryUri: string,
    manifest: AriaScoreBackupManifest,
    files: RestoredScoreFile[]
  ): Promise<RestoreBackupWarning[]> {
    if (!FileSystem.documentDirectory) {
      throw new BackupError(
        "Application document storage is unavailable."
      );
    }

    const destinationScoresDirectory =
      joinUri(
        FileSystem.documentDirectory,
        "scores"
      );

    await ensureDirectory(
      destinationScoresDirectory
    );

    const extractedScoresDirectory =
      joinUri(
        extractionDirectoryUri,
        manifest.contents.scoresDirectory
      );

    const warnings: RestoreBackupWarning[] =
      [];

    for (const score of scores) {
      if (
        !score.fileIncluded ||
        !score.storedFileName
      ) {
        warnings.push({
          reason: "pdf-not-included",
          musicId: score.id,
          message:
            `The PDF for "${score.title}" was not included in the backup.`,
        });

        continue;
      }

      const sourceUri = joinUri(
        extractedScoresDirectory,
        score.storedFileName
      );

      const sourceInfo =
        await FileSystem.getInfoAsync(
          sourceUri
        );

      if (!sourceInfo.exists || sourceInfo.isDirectory || sourceInfo.size === 0) {
        warnings.push({
          reason:
            "pdf-missing-from-archive",
          musicId: score.id,
          message:
            `The backup archive is missing the PDF for "${score.title}".`,
        });

        continue;
      }

      /*
       * Generate a fresh filename so existing managed files are not
       * accidentally overwritten.
       */
      const destinationFileName =
        `${Date.now()}-${score.id}-${Math.random()
          .toString(36)
          .slice(2, 10)}.pdf`;

      const destinationUri = joinUri(
        destinationScoresDirectory,
        destinationFileName
      );

      files.push({ musicId: score.id, localUri: destinationUri });
      try {
        await FileSystem.copyAsync({
          from: sourceUri,
          to: destinationUri,
        });

        const copiedInfo =
          await FileSystem.getInfoAsync(
            destinationUri
          );

        if (!copiedInfo.exists || copiedInfo.isDirectory || copiedInfo.size !== sourceInfo.size) {
          throw new Error(
            "The copied file could not be verified."
          );
        }

      } catch (error) {
        warnings.push({
          reason: "pdf-copy-failed",
          musicId: score.id,
          message:
            error instanceof Error
              ? error.message
              : `The PDF for "${score.title}" could not be restored.`,
        });
      }
    }

    return warnings;
  }

  private async deleteRestoredFiles(
    files: RestoredScoreFile[]
  ): Promise<void> {
    await Promise.all(
        files.map(async (file) => {
        try {
            await FileSystem.deleteAsync(
            file.localUri,
            {
                idempotent: true,
            }
            );
        } catch (error) {
            console.warn(
            `[Backup] Could not remove restored PDF ${file.localUri}:`,
            error
            );
        }
        })
    );
  }

  private async deleteReplacedManagedFiles(
    oldUris: string[],
    retainedUris: Set<string>
  ): Promise<void> {
    if (!FileSystem.documentDirectory) {
        return;
    }

    const managedScoresDirectory =
        joinUri(
        FileSystem.documentDirectory,
        "scores"
        );

    const managedPrefix =
        managedScoresDirectory.endsWith("/")
        ? managedScoresDirectory
        : `${managedScoresDirectory}/`;

    for (const uri of oldUris) {
        if (!uri.startsWith(managedPrefix)) {
        console.warn(
            `[Backup] Skipping non-managed replaced URI: ${uri}`
        );

        continue;
        }

        if (retainedUris.has(uri)) {
        continue;
        }

        try {
        await FileSystem.deleteAsync(uri, {
            idempotent: true,
        });
        } catch (error) {
        console.warn(
            `[Backup] Could not remove replaced PDF ${uri}:`,
            error
        );
        }
    }
  }

  private validateRelations(
    library: AriaScoreLibraryBackup
  ): void {
    const musicIds = new Set(
      library.scores.map(
        score => score.id
      )
    );

    const setlistIds = new Set(
      library.setlists.map(
        setlist => setlist.id
      )
    );

    const setlistEntryKeys = new Set(
      library.setlistItems.map(
        item =>
          `${item.setlistId}:${item.id}`
      )
    );

    const labelIds = new Set(
      library.labels.map(
        label => label.id
      )
    );

    for (
      const item of library.setlistItems
    ) {
      if (
        !musicIds.has(item.musicId)
      ) {
        throw new BackupError(
          `A setlist item refers to missing music record ${item.musicId}.`
        );
      }

      if (
        !setlistIds.has(item.setlistId)
      ) {
        throw new BackupError(
          `A setlist item refers to missing setlist ${item.setlistId}.`
        );
      }
    }

    for (
      const bookmark of
      library.bookmarks
    ) {
      if (
        !musicIds.has(
          bookmark.musicId
        )
      ) {
        throw new BackupError(
          `Bookmark ${bookmark.id} refers to missing music record ${bookmark.musicId}.`
        );
      }
    }

    for (
      const progress of
      library.setlistProgress
    ) {
      if (
        !setlistIds.has(
          progress.setlistId
        )
      ) {
        throw new BackupError(
          `Setlist progress refers to missing setlist ${progress.setlistId}.`
        );
      }

      const entryKey =
        `${progress.setlistId}:${progress.setlistEntryId}`;

      if (
        !setlistEntryKeys.has(
          entryKey
        )
      ) {
        throw new BackupError(
          `Setlist progress refers to missing setlist entry ${progress.setlistEntryId} in setlist ${progress.setlistId}.`
        );
      }
    }

    for (
      const relation of
      library.musicLabels
    ) {
      if (
        !musicIds.has(
          relation.musicId
        ) ||
        !labelIds.has(
          relation.labelId
        )
      ) {
        throw new BackupError(
          "The backup contains an invalid label assignment."
        );
      }
    }

    for (
      const setting of
      library.musicSettings
    ) {
      if (
        !musicIds.has(
          setting.musicId
        )
      ) {
        throw new BackupError(
          `A music setting refers to missing music record ${setting.musicId}.`
        );
      }
    }

    for (
      const setting of
      library.setlistSettings
    ) {
      if (
        !setlistIds.has(
          setting.setlistId
        )
      ) {
        throw new BackupError(
          `A setlist setting refers to missing setlist ${setting.setlistId}.`
        );
      }
    }
  }

  private getFilename(uri: string): string {
    return (
      uri.split("/").pop() ??
      "backup file"
    );
  }
}