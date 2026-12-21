import { AppAlert } from "../utils/appAlert";
// screens/BackupsScreen.tsx

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { RootStackParamList } from "../types";
import {
  BackupError,
  BackupRepository,
  LEGACY_BACKUP_FORMAT_VERSION,
  type RestoreBackupOptions,
  type BackupSummary,
  type CreatedBackup,
} from "../src/services/backup";
import {
  createBackupService,
} from "../src/services/backup/createBackupService";
import { exportBackupFile, shareBackupFile } from "../src/services/backup/backup.destination.service";
import { getDatabase } from "../utils/database";
import { BackupImportService } from "../src/services/backup/backupImportService";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { CommonActions } from "@react-navigation/native";
import { getLastBackupSummary, saveLastBackupSummary } from "../src/services/backup/backup.history";

import { useAppTheme } from "../utils/theme/useAppTheme";

function summarizeBackup({ manifest, fileName }: CreatedBackup): BackupSummary {
  const {
    scoreCount, setlistCount, bookmarkCount, annotatedScoreCount,
    annotationCount, favouriteScoreCount, setlistFolderCount, setlistFolderMembershipCount,
  } = manifest.statistics;
  return {
    fileName,
    createdAt: manifest.createdAt,
    scoreCount,
    setlistCount,
    bookmarkCount,
    annotatedScoreCount,
    annotationCount,
    favouriteScoreCount,
    setlistFolderCount,
    setlistFolderMembershipCount,
  };
}

function describeBackup({ manifest }: CreatedBackup): string {
  const stats = manifest.statistics;
  const lines = [
    `${stats.setlistFolderCount} setlist folders · ${stats.setlistFolderMembershipCount} folder memberships`,
    `${stats.annotatedScoreCount} annotated scores · ${stats.annotationCount} annotations · ${stats.favouriteScoreCount} favourites`,
  ];
  if (stats.omittedPdfCount > 0) {
    lines.push(`${stats.omittedPdfCount} PDFs were omitted. This backup is incomplete and cannot replace a library.`);
  }
  const orphanCount = manifest.orphanedAnnotationMusicIds.length;
  if (orphanCount > 0) {
    lines.push(`Annotations for ${orphanCount} missing scores were omitted.`);
  }
  return lines.join("\n");
}

const confirmLegacyRestore: NonNullable<RestoreBackupOptions["confirmLegacyRestore"]> = (version) => {
  const annotationWarning = version === LEGACY_BACKUP_FORMAT_VERSION
    ? " This backup also predates annotations and favourites. Your current annotations and favourites will be cleared."
    : "";
  return new Promise((resolve) => {
    AppAlert.alert(
      `Restore a version ${version} backup?`,
      `Restoring this backup will clear your current setlist folders, folder memberships, and performance notes.${annotationWarning} Save a new backup first to keep this data.`,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Replace Library", style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
};

export default function BackupsScreen() {
  type BackupsNavigationProp =
    NativeStackNavigationProp<RootStackParamList, "Backups">;

  const navigation =
    useNavigation<BackupsNavigationProp>();
  const { colors } = useAppTheme();

  const [isExporting, setIsExporting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const isBackupBusy = isExporting || isSharing || isImporting;
  const [lastBackup, setLastBackup] =
    useState<BackupSummary | null>(null);

  const [isLoadingLastBackup, setIsLoadingLastBackup] =
    useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadLastBackup =
      async (): Promise<void> => {
        try {
          const summary =
            await getLastBackupSummary();

          if (!cancelled) {
            setLastBackup(summary);
          }
        } catch (error) {
          console.warn(
            "[Backup] Could not load last backup summary:",
            error
          );
        } finally {
          if (!cancelled) {
            setIsLoadingLastBackup(false);
          }
        }
      };

    void loadLastBackup();

    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      header: () => (
        <View
          style={{
            height: 92,
            backgroundColor: colors.background,
            borderBottomWidth: 1,
            borderBottomColor: colors.separator,
            justifyContent: "flex-end",
            paddingHorizontal: 20,
            paddingBottom: 12,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flex: 1,
              }}
            >
              <TouchableOpacity
                onPress={() => {
                    if (!isBackupBusy) {
                        navigation.goBack();
                    }
                }}
                style={{ marginRight: 12 }}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons
                  name="chevron-back"
                  size={28}
                  color={colors.accent}
                />
              </TouchableOpacity>

              <Text
                style={{
                  fontSize: 24,
                  color: colors.text,
                  fontWeight: '400',
                }}
              >
                Backups and Export
              </Text>
            </View>
          </View>
        </View>
      ),
    });
  }, [navigation, colors]);

  async function handleExportBackup(): Promise<void> {
    try {
      setIsExporting(true);

      const backupService = await createBackupService();

      const archive = await backupService.createBackup();

      const result = await exportBackupFile(archive.uri);

      switch (result.status) {
        case "saved": {
          if (archive.manifest.complete) {
            const summary = summarizeBackup(archive);
            await saveLastBackupSummary(summary);
            setLastBackup(summary);
          }
          AppAlert.alert(
            archive.manifest.complete ? "Backup saved" : "Incomplete backup saved",
            describeBackup(archive)
          );

          break;
        }

        case "cancelled":
          // The user dismissed the folder picker.
          // Do not claim that the backup was saved.
          break;

        case "shared":
          /*
          * On iOS, the share sheet does not report whether the user
          * actually chose "Save to Files".
          */
          break;
      }
    } catch (error) {
      console.error("[Backup] Export failed:", error);

      AppAlert.alert(
        "Backup failed",
        error instanceof Error
          ? error.message
          : "The backup could not be exported."
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleShareBackup(): Promise<void> {
    try {
      setIsSharing(true);

      const backupService = await createBackupService();

      const archive = await backupService.createBackup();

      await shareBackupFile(archive.uri);
      AppAlert.alert("Backup details", describeBackup(archive));
    } catch (error) {
      console.error("[Backup] Share failed:", error);

      AppAlert.alert(
        "Unable to share backup",
        error instanceof Error
          ? error.message
          : "The backup could not be shared."
      );
    } finally {
      setIsSharing(false);
    }
  }

  const handleImportBackup = (): void => {
  if (isBackupBusy) {
      return;
    }

    AppAlert.alert(
      "Restore backup?",
      [
        "Restoring a backup will replace the current AriaScore library.",
        "",
        "This replaces scores, annotations, favourites, metadata, setlists, bookmarks, labels, practice targets, practice history, and library settings. Older backups may contain no practice data; create a new backup first.",
      ].join("\n"),
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Choose Backup",
          style: "destructive",
          onPress: () => {
            void performImportBackup();
          },
        },
      ]
    );
  };

  const performImportBackup = async (): Promise<void> => {
    try {
      setIsImporting(true);

      const db = await getDatabase();
      const repository = new BackupRepository(db);
      const importService =
        new BackupImportService(repository);

      const result =
        await importService.pickAndRestoreBackup({
          mode: "replace",
          confirmLegacyRestore,
        });

      /*
      * The user closed the document picker.
      */
      if (!result) {
        return;
      }

      const summary = [
        `${result.restoredAnnotatedScoreCount} annotated scores · ${result.restoredAnnotationCount} annotations restored`,
        `${result.restoredFavouriteScoreCount} favourites restored`,
        `${result.restoredScoreCount} score${
          result.restoredScoreCount === 1 ? "" : "s"
        } restored`,
        `${result.restoredSetlistCount} setlist${
          result.restoredSetlistCount === 1 ? "" : "s"
        } restored`,
        `${result.restoredSetlistFolderCount} setlist folders · ${result.restoredSetlistFolderMembershipCount} folder memberships restored`,
        `${result.restoredBookmarkCount} bookmark${
          result.restoredBookmarkCount === 1 ? "" : "s"
        } restored`,
        `${result.restoredLabelCount} label${
          result.restoredLabelCount === 1 ? "" : "s"
        } restored`,
      ];

      if (result.omittedScoreCount > 0) {
        summary.push(
          "",
          `${result.omittedScoreCount} score${
            result.omittedScoreCount === 1 ? " was" : "s were"
          } omitted because the corresponding PDF could not be restored.`
        );
      }

      if (result.warnings.length > 0) {
        const visibleWarnings = result.warnings.slice(0, 5);
        summary.push("", ...visibleWarnings.map((warning) => warning.message));
        if (result.warnings.length > visibleWarnings.length) {
          summary.push(`${result.warnings.length - visibleWarnings.length} more warnings.`);
        }
        console.warn("[Backup] Restore warnings:", result.warnings);
      }

      AppAlert.alert(
        result.warnings.length > 0 || result.omittedScoreCount > 0
          ? "Backup restored with warnings"
          : "Backup restored",
        summary.join("\n"),
        [
          {
            text: "Continue",
            onPress: () => {
              navigation.dispatch(
                CommonActions.reset({
                  index: 0,
                  routes: [
                    {
                      name: "Dashboard",
                    },
                  ],
                })
              );
            },
          },
        ]
      );
    } catch (error) {
      console.error(
        "[Backup] Import failed:",
        error
      );

      const message =
        error instanceof BackupError
          ? error.message
          : error instanceof Error
            ? error.message
            : "The backup could not be restored.";

      AppAlert.alert(
        "Restore failed",
        message
      );
    } finally {
      setIsImporting(false);
    }
  };

  const formattedLastBackup = lastBackup
    ? new Date(lastBackup.createdAt).toLocaleString(
        "en-BB",
        {
          dateStyle: "medium",
          timeStyle: "short",
        }
      )
    : "No backup created during this session";

  return (
    <ScrollView
      style={{
        flex: 1,
        backgroundColor: colors.background,
      }}
      contentContainerStyle={{
        padding: 24,
        paddingBottom: 48,
      }}
    >
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 24,
          padding: 28,
          marginBottom: 20,
          elevation: 2,
          shadowColor: "#000",
          shadowOpacity: 0.06,
          shadowRadius: 10,
          shadowOffset: {
            width: 0,
            height: 4,
          },
        }}
      >
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            backgroundColor: colors.selectedBackground,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
          }}
        >
          <Ionicons
            name="archive-outline"
            size={28}
            color={colors.accent}
          />
        </View>

        <Text
          style={{
            fontSize: 30,
            fontWeight: "600",
            color: colors.text,
          }}
        >
          Backups
        </Text>

        <Text
          style={{
            fontSize: 16,
            lineHeight: 24,
            color: colors.secondaryText,
            marginTop: 12,
          }}
        >
          Export a portable copy of your AriaScore library, including metadata, setlists, bookmarks and locally managed PDF files. The backup can be saved to
          Files, Google Drive, OneDrive, or another
          compatible application.
        </Text>
      </View>

      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 20,
          padding: 22,
          marginBottom: 20,
          elevation: 1,
          shadowColor: "#000",
          shadowOpacity: 0.04,
          shadowRadius: 8,
          shadowOffset: {
            width: 0,
            height: 3,
          },
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 4,
          }}
        >
          <Ionicons
            name="document-text-outline"
            size={24}
            color={colors.accent}
          />

          <Text
            style={{
              fontSize: 21,
              fontWeight: "700",
              color: colors.text,
              marginLeft: 10,
            }}
          >
            Export Full Backup
          </Text>
        </View>

        {[
          "Scores, favourites, and library metadata",
          "Pen and highlighter annotations",
          "Setlists, folders, and folder memberships",
          "Setlist score order and performance notes",
          "Bookmarks",
          "Portable backup format information",
          "Application and database schema versions",
        ].map((item) => (
          <View
            key={item}
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              marginTop: 12,
            }}
          >
            <Ionicons
              name="checkmark-circle"
              size={19}
              color={colors.accent}
              style={{ marginTop: 2 }}
            />

            <Text
              style={{
                flex: 1,
                fontSize: 16,
                lineHeight: 24,
                color: colors.secondaryText,
                marginLeft: 10,
              }}
            >
              {item}
            </Text>
          </View>
        ))}
      </View>

      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 20,
          padding: 22,
          marginBottom: 20,
          elevation: 1,
          shadowColor: "#000",
          shadowOpacity: 0.04,
          shadowRadius: 8,
          shadowOffset: {
            width: 0,
            height: 3,
          },
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <Ionicons
            name="information-circle-outline"
            size={24}
            color={colors.accent}
          />

          <Text
            style={{
              fontSize: 21,
              fontWeight: "700",
              color: colors.text,
              marginLeft: 10,
            }}
          >
            Current Backup Scope
          </Text>
        </View>

        <Text
          style={{
            fontSize: 16,
            lineHeight: 24,
            color: colors.secondaryText,
            marginTop: 12,
          }}
        >
          Backups include score PDFs, annotations, favourites, setlists, bookmarks, and library reader settings.
        </Text>

        <View
          style={{
            backgroundColor: colors.surfaceSecondary,
            borderRadius: 14,
            padding: 14,
            marginTop: 16,
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: "600",
              color: colors.text,
            }}
          >
            Last backup
          </Text>

          <Text
            style={{
              fontSize: 15,
              lineHeight: 22,
              color: colors.secondaryText,
              marginTop: 4,
            }}
          >
            {formattedLastBackup}
          </Text>

          {lastBackup && (
            <Text
              style={{
                fontSize: 14,
                lineHeight: 21,
                color: colors.secondaryText,
                marginTop: 8,
              }}
            >
              {lastBackup.scoreCount} scores ·{" "}
              {lastBackup.setlistCount} setlists ·{" "}
              {lastBackup.bookmarkCount} bookmarks
              {lastBackup.setlistFolderCount !== undefined &&
                `\n${lastBackup.setlistFolderCount} setlist folders · ${lastBackup.setlistFolderMembershipCount} folder memberships`}
              {lastBackup.annotationCount !== undefined &&
                `\n${lastBackup.annotatedScoreCount} annotated scores · ${lastBackup.annotationCount} annotations · ${lastBackup.favouriteScoreCount} favourites`}
            </Text>
          )}
        </View>
      </View>

      {/* <View style={{ flexDirection: "row", gap: 12, marginBottom: 20, justifyContent: "center" }}> */}
        <TouchableOpacity
          onPress={handleExportBackup}
          disabled={isBackupBusy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Save backup"
          accessibilityState={{
            disabled: isBackupBusy,
            busy: isExporting,
          }}
          style={{
            minHeight: 54,
            backgroundColor: isBackupBusy ? colors.surfaceSecondary : colors.accent,
            borderRadius: 14,
            paddingVertical: 14,
            paddingHorizontal: 18,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 12,
          }}
        >
        {isExporting ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <ActivityIndicator size="small" color={isBackupBusy ? colors.disabledText : colors.onAccent} />

            <Text
              style={{
                color: isBackupBusy ? colors.disabledText : colors.onAccent,
                fontSize: 16,
                fontWeight: "700",
                marginLeft: 10,
              }}
            >
              Saving Backup…
            </Text>
          </View>
        ) : (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Ionicons
              name="save-outline"
              size={21}
              color={isBackupBusy ? colors.disabledText : colors.onAccent}
            />

            <Text
              style={{
                color: isBackupBusy ? colors.disabledText : colors.onAccent,
                fontSize: 16,
                fontWeight: "700",
                marginLeft: 9,
              }}
            >
              Save Backup
            </Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleShareBackup}
        disabled={isBackupBusy}
        accessibilityRole="button"
        accessibilityLabel="Share backup"
        accessibilityState={{ disabled: isBackupBusy, busy: isSharing }}
        style={{
          minHeight: 54,
          backgroundColor: isBackupBusy ? colors.surfaceSecondary : colors.accent,
          borderRadius: 14,
          paddingVertical: 14,
          paddingHorizontal: 18,
          alignItems: "center",
          justifyContent: "center",
          opacity: !isBackupBusy ? 0.85 : 1,
          marginBottom: 12,
        }}
      >
        {isSharing ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <ActivityIndicator size="small" color={isBackupBusy ? colors.disabledText : colors.onAccent} />

            <Text
              style={{
                color: isBackupBusy ? colors.disabledText : colors.onAccent,
                fontSize: 16,
                fontWeight: "700",
                marginLeft: 10,
              }}
            >
              Preparing Backup…
            </Text>
          </View>
        ) : (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Ionicons
              name="share-outline"
              size={21}
              color={isBackupBusy ? colors.disabledText : colors.onAccent}
            />

            <Text
              style={{
                color: isBackupBusy ? colors.disabledText : colors.onAccent,
                fontSize: 16,
                fontWeight: "700",
                marginLeft: 9,
              }}
            >
              Share Backup
            </Text>
          </View>
        )}
      </TouchableOpacity>
      {/* </View> */}

      <TouchableOpacity
        onPress={handleImportBackup}
        disabled={isBackupBusy}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Restore backup"
        accessibilityHint="Replaces the current library with a selected AriaScore backup"
        accessibilityState={{
          disabled: isBackupBusy,
          busy: isImporting,
        }}
        style={{
          minHeight: 54,
          backgroundColor: isBackupBusy
            ? colors.surfaceSecondary
            : colors.warning,
          borderRadius: 14,
          paddingVertical: 14,
          paddingHorizontal: 18,
          alignItems: "center",
          justifyContent: "center",
          opacity:
            !isBackupBusy
              ? 0.85
              : 1,
        }}
      >
        {isImporting ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <ActivityIndicator
              size="small"
              color={isBackupBusy ? colors.disabledText : colors.onWarning}
            />

            <Text
              style={{
                color: isBackupBusy ? colors.disabledText : colors.onWarning,
                fontSize: 16,
                fontWeight: "700",
                marginLeft: 10,
              }}
            >
              Restoring Backup…
            </Text>
          </View>
        ) : (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Ionicons
              name="download-outline"
              size={21}
              color={isBackupBusy ? colors.disabledText : colors.onWarning}
            />

            <Text
              style={{
                color: isBackupBusy ? colors.disabledText : colors.onWarning,
                fontSize: 16,
                fontWeight: "700",
                marginLeft: 9,
              }}
            >
              Restore Backup
            </Text>
          </View>
        )}
      </TouchableOpacity>

      <Text
        style={{
          marginTop: 10,
          paddingHorizontal: 12,
          color: colors.secondaryText,
          fontSize: 13,
          lineHeight: 19,
          textAlign: "center",
        }}
      >
        Restoring a backup replaces the current library and its settings.
      </Text>
    </ScrollView>
  );
}