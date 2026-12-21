import ScreenGuide, {GuideTarget} from "../components/ScreenGuide";

import React, {
  useState,
  useRef,
  useCallback,
  useMemo,
  useLayoutEffect,
} from "react";

import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useFocusEffect,
} from "@react-navigation/native";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import DraggableFlatList, {
  RenderItemParams,
} from "react-native-draggable-flatlist";

import { useAppTheme } from "../utils/theme/useAppTheme";

import type {
  MusicItemWithAllData,
  Setlist,
  SetlistEntryWithMusic,
} from "../types";

import {
  addSetlistEntry,
  getSetlistEntries,
  getMusicWithAllData,
  getSetlistById,
  removeSetlistEntry,
  updateSetlistOrder,
  updateSetlist,
  deleteSetlist,
  markSetlistOpened,
} from "../utils/database";

import {
  updateSetlistNotes,
  updateSetlistEntryNotes,
} from "../utils/setlists/notes";

import AddScoreToSetlistModal, {
  type ExcerptToAdd,
} from "../components/AddScoreToSetlistModal";

import DeleteModal from "../components/DeleteModal";

import SetlistPdfExportModal from "../components/setlists/SetlistPdfExportModal";
import SetlistDetailHeader from "../components/setlists/SetlistDetailHeader";
import SetlistDetailOverview from "../components/setlists/SetlistDetailOverview";
import SetlistEntryCard from "../components/setlists/SetlistEntryCard";
import SetlistFormModal from "../components/setlists/SetlistFormModal";
import SetlistNotesModal from "../components/setlists/SetlistNotesModal";

type DialogState =
  | { type: "none" }
  | { type: "edit-setlist" }
  | { type: "setlist-notes" }
  | {
      type: "entry-notes";
      entry: SetlistEntryWithMusic;
    }
  | { type: "delete-setlist" };

export default function SetlistDetailScreen({
  route,
  navigation,
}: any) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  const { setlistId } = route.params;

  const [setlist, setSetlist] =
    useState<Setlist | null>(null);

  const [entries, setEntries] =
    useState<SetlistEntryWithMusic[]>([]);

  const entriesRef =
    useRef<SetlistEntryWithMusic[]>([]);

  const [allScores, setAllScores] =
    useState<MusicItemWithAllData[]>([]);

  const [exportEntries, setExportEntries] = useState<SetlistEntryWithMusic[] | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState<string | null>(null);

  const [addScoresVisible, setAddScoresVisible] =
    useState(false);

  const [dialog, setDialog] =
    useState<DialogState>({
      type: "none",
    });

  const orderSavingRef = useRef(false);
  const deletingRef = useRef(false);

  // ----------------------------------
  // Navigation header.
  // ----------------------------------

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  // ----------------------------------
  // Loading operations.
  // ----------------------------------

  const replaceEntries = useCallback(
    (nextEntries: SetlistEntryWithMusic[]) => {
      entriesRef.current = nextEntries;
      setEntries(nextEntries);
    },
    []
  );

  const loadSetlist = useCallback(
    async () => {
      const result =
        await getSetlistById(setlistId);

      setSetlist(result);

      return result;
    },
    [setlistId]
  );

  const loadScores = useCallback(
    async () => {
      const setlistEntries =
        await getSetlistEntries(
          setlistId
        );

      const allMusic =
        await getMusicWithAllData();

      const musicMap = new Map<
        number,
        MusicItemWithAllData
      >();

      for (const music of allMusic) {
        if (music.id != null) {
          musicMap.set(music.id, music);
        }
      }

      const nextEntries:
        SetlistEntryWithMusic[] = [];

      for (const entry of setlistEntries) {
        const music =
          musicMap.get(entry.music_id);

        if (!music) continue;

        nextEntries.push({
          ...entry,
          music,
        });
      }

      setAllScores(allMusic);

      replaceEntries(nextEntries);
    },
    [setlistId, replaceEntries]
  );

  const loadScreen = useCallback(
    async (showLoading = true) => {
      if (showLoading) {
        setLoading(true);
      }

      setLoadError(null);

      try {
        const result =
          await loadSetlist();

        if (!result) {
          replaceEntries([]);

          setLoadError(
            "This setlist could not be found."
          );

          return;
        }

        await loadScores();
      } catch (error) {
        console.error(
          "Could not load setlist:",
          error
        );

        setLoadError(
          "Could not load the setlist."
        );
      } finally {
        setLoading(false);
      }
    },
    [
      loadSetlist,
      loadScores,
      replaceEntries,
    ]
  );

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        try {
          await markSetlistOpened(
            setlistId
          );
        } catch (error) {
          console.error(
            "Could not update opening history:",
            error
          );
        }

        await loadScreen(false);
      })();
    }, [setlistId, loadScreen])
  );

  // ----------------------------------
  // Derived values.
  // ----------------------------------

  const totalPages = useMemo(
    () =>
      entries.reduce((sum, entry) => {
        if (
          entry.start_page != null &&
          entry.end_page != null
        ) {
          return (
            sum +
            Math.max(
              0,
              entry.end_page -
                entry.start_page +
                1
            )
          );
        }

        return (
          sum +
          (entry.music.metadata?.page_count ??
            0)
        );
      }, 0),
    [entries]
  );

  const entryIndices = useMemo(
    () =>
      new Map(
        entries.map((entry, index) => [
          entry.id,
          index,
        ])
      ),
    [entries]
  );

  const getEntryTitle = (
    entry: SetlistEntryWithMusic
  ) =>
    entry.entry_title?.trim() ||
    entry.music.metadata?.title?.trim() ||
    entry.music.title?.trim() ||
    "Untitled Score";

  // ----------------------------------
  // Reader navigation.
  // ----------------------------------

  const openEntry = useCallback(
    (
      entryId: number,
      startInPerformanceMode: boolean = false
    ) => {
      const currentEntries =
        entriesRef.current;

      const index =
        currentEntries.findIndex(
          entry => entry.id === entryId
        );

      if (index === -1) return;

      const entry = currentEntries[index];

      if (!entry.music.uri) {
        Alert.alert(
          "Score unavailable",
          "The selected score could not be opened."
        );

        return;
      }

      navigation.navigate("Reader", {
        uri: entry.music.uri,

        musicId: entry.music_id,

        startPage:
          entry.start_page ?? 1,

        origin: "setlist",

        sessionOverrides: startInPerformanceMode
          ? { performanceMode: true }
          : undefined,

        context: {
          setlistId,

          setlistName:
            setlist?.name ?? "",

          setlistDescription:
            setlist?.description ??
            undefined,

          setlistNotes:
            setlist?.notes ?? null,

          currentIndex: index + 1,

          totalItems:
            currentEntries.length,

          entries: currentEntries.map(
            ({ music, ...item }) => item
          ),
        },
      });
    },
    [
      navigation,
      setlistId,
      setlist,
    ]
  );

  const openSetlist = useCallback(() => {
    const firstEntry =
      entriesRef.current[0];

    if (firstEntry) {
      openEntry(firstEntry.id, true);
    }
  }, [openEntry]);

  // ----------------------------------
  // Add scores and excerpts.
  // ----------------------------------

  const handleAddFullScores = async (
    selectedIds: number[]
  ) => {
    try {
      for (const musicId of selectedIds) {
        await addSetlistEntry(
          musicId,
          setlistId,
          null,
          null,
          null
        );
      }

      setAddScoresVisible(false);

      await loadScores();
    } catch (error) {
      console.error(
        "Could not add scores:",
        error
      );

      await loadScreen(false);

      Alert.alert(
        "Could not add all scores",
        "Check the setlist before trying again."
      );
    }
  };

  const handleAddExcerpt = async (
    excerpt: ExcerptToAdd
  ) => {
    await addSetlistEntry(
      excerpt.musicId,
      setlistId,
      excerpt.entryTitle,
      excerpt.startPage,
      excerpt.endPage
    );

    await loadScores();
  };

  // ----------------------------------
  // Performance order.
  // ----------------------------------

  const handleDragEnd = async ({
    data,
  }: {
    data: SetlistEntryWithMusic[];
  }) => {
    if (orderSavingRef.current) return;

    const previous =
      entriesRef.current;

    const unchanged =
      previous.length === data.length &&
      previous.every(
        (entry, index) =>
          entry.id === data[index].id
      );

    if (unchanged) return;

    orderSavingRef.current = true;

    replaceEntries(data);

    try {
      await updateSetlistOrder(
        setlistId,
        data.map(entry => entry.id)
      );
    } catch (error) {
      console.error(
        "Could not save performance order:",
        error
      );

      replaceEntries(previous);

      await loadScreen(false);

      Alert.alert(
        "Could not reorder scores",
        "Please try again."
      );
    } finally {
      orderSavingRef.current = false;
    }
  };

  // ----------------------------------
  // Remove an individual entry.
  // ----------------------------------

  const handleRemoveEntry = async (
    entryId: number
  ) => {
    try {
      await removeSetlistEntry(
        entryId
      );

      const nextEntries =
        entriesRef.current.filter(
          entry => entry.id !== entryId
        );

      replaceEntries(nextEntries);

      await updateSetlistOrder(
        setlistId,
        nextEntries.map(entry => entry.id)
      );
    } catch (error) {
      console.error(
        "Could not remove setlist entry:",
        error
      );

      await loadScreen(false);

      Alert.alert(
        "Could not remove entry",
        "Please check the setlist and try again."
      );
    }
  };

  // ----------------------------------
  // Dialog management.
  // ----------------------------------

  const closeDialog = useCallback(() => {
    setDialog({
      type: "none",
    });
  }, []);

  const editSetlist = () => {
    if (!setlist) return;

    setDialog({
      type: "edit-setlist",
    });
  };

  const editSetlistNotes = () => {
    if (!setlist) return;

    setDialog({
      type: "setlist-notes",
    });
  };

  const editEntryNotes = (
    entry: SetlistEntryWithMusic
  ) => {
    setDialog({
      type: "entry-notes",
      entry,
    });
  };

  // ----------------------------------
  // Save setlist properties.
  // ----------------------------------

  const handleEditSetlist = async (
    name: string,
    description: string
  ) => {
    await updateSetlist(
      setlistId,
      name,
      description
    );

    setSetlist(previous =>
      previous
        ? {
            ...previous,
            name,
            description,
            updated_at:
              new Date().toISOString(),
          }
        : previous
    );
  };

  const handleSaveSetlistNotes = async (
    notes: string | null
  ) => {
    await updateSetlistNotes(
      setlistId,
      notes
    );

    setSetlist(previous =>
      previous
        ? {
            ...previous,
            notes,
            updated_at:
              new Date().toISOString(),
          }
        : previous
    );
  };

  const handleSaveEntryNotes = async (
    entryId: number,
    notes: string | null
  ) => {
    await updateSetlistEntryNotes(
      entryId,
      notes
    );

    const nextEntries =
      entriesRef.current.map(entry =>
        entry.id === entryId
          ? {
              ...entry,
              notes,
            }
          : entry
      );

    replaceEntries(nextEntries);

    setSetlist(previous =>
      previous
        ? {
            ...previous,
            updated_at:
              new Date().toISOString(),
          }
        : previous
    );
  };

  // ----------------------------------
  // Delete setlist.
  // ----------------------------------

  const handleDeleteSetlist = async () => {
    if (deletingRef.current) return;

    deletingRef.current = true;

    closeDialog();

    try {
      await deleteSetlist(setlistId);

      navigation.goBack();
    } catch (error) {
      console.error(
        "Could not delete setlist:",
        error
      );

      Alert.alert(
        "Could not delete setlist",
        "Please try again."
      );
    } finally {
      deletingRef.current = false;
    }
  };

  // ----------------------------------
  // Render entry cards.
  // ----------------------------------

  const renderEntry = ({
    item,
    drag,
    isActive,
  }: RenderItemParams<SetlistEntryWithMusic>) => {
    return (
      <GuideTarget name={entryIndices.get(item.id)===0?"firstEntry":"entry-"+item.id}><SetlistEntryCard
        entry={item}

        index={
          entryIndices.get(item.id) ?? 0
        }

        isActive={isActive}

        onDrag={() => {
          if (!orderSavingRef.current) {
            drag();
          }
        }}

        onOpen={() =>
          openEntry(item.id)
        }

        onEditNotes={() =>
          editEntryNotes(item)
        }

        onRemove={() =>
          void handleRemoveEntry(item.id)
        }
      /></GuideTarget>
    );
  };

  // ----------------------------------
  // Render active dialog.
  // ----------------------------------

  const renderDialog = () => {
    switch (dialog.type) {
      case "none":
        return null;

      case "edit-setlist":
        return (
          <SetlistFormModal
            mode="edit"

            initialName={
              setlist?.name ?? ""
            }

            initialDescription={
              setlist?.description
            }

            onCancel={closeDialog}

            onSave={
              handleEditSetlist
            }
          />
        );

      case "setlist-notes":
        return (
          <SetlistNotesModal
            title="Performance Notes"

            description={
              setlist?.name
            }

            initialNotes={
              setlist?.notes
            }

            onCancel={closeDialog}

            onSave={
              handleSaveSetlistNotes
            }
          />
        );

      case "entry-notes":
        return (
          <SetlistNotesModal
            title="Entry Notes"

            description={
              getEntryTitle(
                dialog.entry
              )
            }

            initialNotes={
              dialog.entry.notes
            }

            onCancel={closeDialog}

            onSave={notes =>
              handleSaveEntryNotes(
                dialog.entry.id,
                notes
              )
            }
          />
        );

      case "delete-setlist":
        return (
          <DeleteModal
            itemId={setlistId}

            title={
              `Delete "${setlist?.name ?? "Setlist"}"?`
            }

            message={
              "This permanently removes the " +
              "setlist from all folders, but " +
              "not the scores in your library."
            }

            confirmLabel="Delete"

            onCancel={closeDialog}

            onDelete={
              handleDeleteSetlist
            }
          />
        );
    }
  };

  // ----------------------------------
  // Main screen.
  // ----------------------------------

  return (
    <ScreenGuide id="setlistAdd" enabled={!!setlist && !loading && !loadError && !addScoresVisible && entries.length===0} actionLabel="Add scores" onAction={()=>setAddScoresVisible(true)} steps={[{target:"addScores",title:"Build your setlist",body:"Choose full scores or excerpts from your library to build your programme."}]}>
    <ScreenGuide id="setlistPerform" enabled={!!setlist && !loading && !loadError && !addScoresVisible && entries.length>0} steps={[{target:"firstEntry",title:"Arrange your programme",body:"Drag entries into performance order. Tap a score to open it, or use its options to manage notes or remove it."},{target:"perform",title:"Ready to perform",body:"Open Setlist starts at the first score in performance mode."}]}>
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            colors.background,
        },
      ]}
    >
      {setlist ? (
        <SetlistDetailHeader
          title={setlist.name}

          onBack={() =>
            navigation.goBack()
          }

          onAddScores={() =>
            setAddScoresVisible(true)
          }

          onExport={entries.length && !loading ? () => setExportEntries([...entriesRef.current]) : undefined}

          onEdit={editSetlist}

          onEditNotes={
            editSetlistNotes
          }

          onSettings={() =>
            navigation.navigate(
              "SetlistSettings",
              {
                setlistId,
              }
            )
          }

          onDelete={() =>
            setDialog({
              type: "delete-setlist",
            })
          }
        />
      ) : (
        <View
          style={[
            styles.fallbackHeader,
            {
              paddingTop: insets.top,
              borderBottomColor:
                colors.separator,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() =>
              navigation.goBack()
            }
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="chevron-back"
              size={26}
              color={colors.accent}
            />
          </TouchableOpacity>

          <Text
            style={[
              styles.fallbackTitle,
              {
                color: colors.text,
              },
            ]}
          >
            Setlist
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centre}>
          <ActivityIndicator
            size="large"
            color={colors.accent}
          />
        </View>
      ) : loadError || !setlist ? (
        <View style={styles.centre}>
          <Ionicons
            name="alert-circle-outline"
            size={42}
            color={colors.secondaryText}
          />

          <Text
            style={[
              styles.errorText,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {loadError ??
              "Setlist unavailable."}
          </Text>

          <TouchableOpacity
            onPress={() =>
              void loadScreen()
            }
            style={[
              styles.retryButton,
              {
                backgroundColor:
                  colors.accent,
              },
            ]}
          >
            <Text
              style={{
                color: colors.onAccent,
                fontWeight: "600",
              }}
            >
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <DraggableFlatList
          containerStyle={[
            styles.listViewport,
            { marginBottom: insets.bottom },
          ]}
          style={styles.listViewport}
          data={entries}

          keyExtractor={item =>
            item.id.toString()
          }

          renderItem={renderEntry}

          onDragEnd={handleDragEnd}

          alwaysBounceVertical

          showsVerticalScrollIndicator={
            false
          }

          contentContainerStyle={styles.listContent}

          ListFooterComponent={
            <View style={styles.listFooter} />
          }

          ListHeaderComponent={
            <SetlistDetailOverview
              description={
                setlist.description
              }

              notes={
                setlist.notes
              }

              entryCount={
                entries.length
              }

              totalPages={
                totalPages
              }

              onOpen={
                openSetlist
              }

              onEditNotes={
                editSetlistNotes
              }

              onAddScores={() =>
                setAddScoresVisible(true)
              }
            />
          }

          ListEmptyComponent={
            <View style={styles.empty}>
              <View
                style={[
                  styles.emptyIcon,
                  {
                    backgroundColor:
                      colors.surfaceSecondary,
                  },
                ]}
              >
                <Ionicons
                  name="musical-notes-outline"
                  size={36}
                  color={colors.secondaryText}
                />
              </View>

              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: colors.text,
                  },
                ]}
              >
                No scores yet
              </Text>

              <Text
                style={[
                  styles.emptyDescription,
                  {
                    color:
                      colors.secondaryText,
                  },
                ]}
              >
                Add full scores or excerpts
                to build your performance
                programme.
              </Text>

              <TouchableOpacity
                onPress={() =>
                  setAddScoresVisible(true)
                }
                style={[
                  styles.addButton,
                  {
                    backgroundColor:
                      colors.accent,
                  },
                ]}
              >
                <Ionicons
                  name="add"
                  size={20}
                  color={colors.onAccent}
                />

                <Text
                  style={[
                    styles.addLabel,
                    {
                      color: colors.onAccent,
                    },
                  ]}
                >
                  Add Scores
                </Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      <AddScoreToSetlistModal
        visible={addScoresVisible}

        scores={allScores}

        onClose={() =>
          setAddScoresVisible(false)
        }

        onAddFullScores={
          handleAddFullScores
        }

        onAddExcerpt={
          handleAddExcerpt
        }
      />

      {setlist && exportEntries && <SetlistPdfExportModal title={setlist.name} entries={exportEntries} onClose={() => setExportEntries(null)} />}
      {renderDialog()}
    </View>
    </ScreenGuide>
    </ScreenGuide>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  listViewport: {
    flex: 1,
    minHeight: 0,
  },

  listContent: {
    flexGrow: 1,
  },

  listFooter: {
    height: 24,
  },

  fallbackHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    borderBottomWidth:
      StyleSheet.hairlineWidth,
  },

  backButton: {
    width: 42,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },

  fallbackTitle: {
    fontSize: 24,
    fontWeight: "600",
    marginLeft: 4,
  },

  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },

  errorText: {
    fontSize: 15,
    textAlign: "center",
  },

  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },

  empty: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 40,
    gap: 12,
  },

  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyTitle: {
    fontSize: 19,
    fontWeight: "600",
  },

  emptyDescription: {
    maxWidth: 320,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },

  addButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
    gap: 6,
  },

  addLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
});
