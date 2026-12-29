import { AppAlert } from "../utils/appAlert";

import React, {
  useState,
  useRef,
  useCallback,
  useMemo,
  useLayoutEffect,
  useEffect,
} from "react";

import {
  View,
  Text,
  TouchableOpacity,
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
  updateSetlistSections,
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
import { applyEntryOrder, createSetlistOrderWriter } from "../utils/setlists/reordering";
import { assignSection, createSection, moveSection, renameSection, sameSectionSlots, sectionGroups, sectionName } from "../utils/setlists/sections";
import SetlistSectionModal from "../components/setlists/SetlistSectionModal";
import SetlistFormModal from "../components/setlists/SetlistFormModal";
import SetlistNotesModal from "../components/setlists/SetlistNotesModal";

const ENTRY_DRAG_ANIMATION = {
  damping: 24,
  stiffness: 200,
  overshootClamping: true,
};
const entryKeyExtractor = (entry: SetlistEntryWithMusic) => String(entry.id);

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

  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [sectionEditor, setSectionEditor] = useState<{ mode: "assign"; entryId: number } | { mode: "rename"; name: string } | { mode: "create" } | null>(null);
  const sections = useMemo(() => sectionGroups(entries), [entries]);
  const hasSections = sections.some(group => group.name !== null);
  const sectionNames = useMemo(() => [...new Set(sections.flatMap(group => group.name ? [group.name] : []))], [sections]);
  const groupByEntry = useMemo(() => new Map(sections.flatMap(group => group.entries.map(entry => [entry.id, group] as const))), [sections]);
  const visibleEntries = useMemo(() => sections.flatMap(group => collapsedSections.has(group.key) ? group.entries.slice(0, 1) : group.entries), [sections, collapsedSections]);
  const hasCollapsed = visibleEntries.length !== entries.length || sections.some(group => collapsedSections.has(group.key));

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

  const orderRevision = useRef(0);
  const dragActive = useRef(false);
  const entryMutation = useRef(false);
  const failedOrder = useRef<readonly number[] | null>(null);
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

  const orderWriter = useMemo(() => createSetlistOrderWriter(
    ids => updateSetlistOrder(setlistId, ids),
    (confirmed, error) => {
      console.error("Could not save performance order:", error);
      // Never replace the list beneath a finger. Restore the last committed
      // order when the current gesture finishes if there is no new drop.
      if (dragActive.current) {
        failedOrder.current = confirmed;
        return;
      }
      const restored = applyEntryOrder(entriesRef.current, confirmed);
      if (restored) replaceEntries(restored);
      AppAlert.alert("Could not reorder scores", "Please try again.");
    },
  ), [setlistId, replaceEntries]);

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
      await orderWriter.wait();
      const revision = orderRevision.current;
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

      if (!dragActive.current && revision === orderRevision.current && !orderWriter.isSaving()) {
        replaceEntries(nextEntries);
      }
    },
    [setlistId, replaceEntries, orderWriter]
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
        AppAlert.alert(
          "Score unavailable",
          "This score is not downloaded. Open the Library to download it before performing."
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
    if(entriesRef.current.some(entry=>!entry.music.uri)){
      AppAlert.alert("Download required","Download the cloud-only scores in the Library before starting this setlist.");
      return;
    }
    const firstEntry =
      entriesRef.current[0];

    if (firstEntry) {
      openEntry(firstEntry.id, true);
    }
  }, [openEntry]);

  useEffect(() => {
    if (!route.params.startPerformance || loading || loadError || !setlist) return;
    navigation.setParams({ startPerformance: undefined });
    openSetlist();
  }, [route.params.startPerformance, loading, loadError, setlist, openSetlist, navigation]);

  // ----------------------------------
  // Add scores and excerpts.
  // ----------------------------------

  const handleAddFullScores = async (
    selectedIds: number[]
  ) => {
    entryMutation.current = true;
    try {
      await orderWriter.wait();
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

      AppAlert.alert(
        "Could not add all scores",
        "Check the setlist before trying again."
      );
    } finally {
      entryMutation.current = false;
    }
  };

  const handleAddExcerpt = async (
    excerpt: ExcerptToAdd
  ) => {
    entryMutation.current = true;
    try {
      await orderWriter.wait();
      await addSetlistEntry(
        excerpt.musicId,
        setlistId,
        excerpt.entryTitle,
        excerpt.startPage,
        excerpt.endPage
      );

      await loadScores();
    } finally {
      entryMutation.current = false;
    }
  };

  // ----------------------------------
  // Performance order.
  // ----------------------------------

  const handleDragEnd = useCallback(({ data }: { data: SetlistEntryWithMusic[] }) => {
    dragActive.current = false;
    const previous = entriesRef.current;
    const ids = data.map(entry => entry.id);
    const rollback = failedOrder.current;
    failedOrder.current = null;

    const reordered = applyEntryOrder(previous, ids);
    if (reordered && !sameSectionSlots(previous, reordered)) {
      replaceEntries([...previous]);
      AppAlert.alert("Move to section", "Use the section button on a score to move it between sections.");
      return;
    }
    const changed = reordered && ids.some((id, index) => id !== previous[index].id);
    if (!changed || !reordered) {
      if (rollback) {
        const restored = applyEntryOrder(previous, rollback);
        if (restored) replaceEntries(restored);
        AppAlert.alert("Could not reorder scores", "Please try again.");
      }
      return;
    }

    orderRevision.current++;
    replaceEntries(reordered);
    void orderWriter.enqueue(ids, rollback ?? previous.map(entry => entry.id));
  }, [orderWriter, replaceEntries]);

  // ----------------------------------
  // Remove an individual entry.
  // ----------------------------------

  const handleRemoveEntry = async (
    entryId: number
  ) => {
    if (entryMutation.current || dragActive.current) return;
    entryMutation.current = true;
    try {
      await orderWriter.wait();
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

      AppAlert.alert(
        "Could not remove entry",
        "Please check the setlist and try again."
      );
    } finally {
      entryMutation.current = false;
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
      await orderWriter.wait();
      await deleteSetlist(setlistId);

      navigation.goBack();
    } catch (error) {
      console.error(
        "Could not delete setlist:",
        error
      );

      AppAlert.alert(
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

  const changeSections = async (transform: (current: SetlistEntryWithMusic[]) => SetlistEntryWithMusic[]) => {
    if (entryMutation.current || dragActive.current) throw Error("Finish the current edit first.");
    entryMutation.current = true;
    try {
      await orderWriter.wait();
      const next = transform(entriesRef.current);
      await updateSetlistSections(setlistId, next);
      orderRevision.current++;
      replaceEntries(next.map((entry, index) => ({ ...entry, position: index + 1 })));
    } finally { entryMutation.current = false; }
  };

  const saveSection = async (name: string | null, entryIds: number[] = []) => {
    if (!sectionEditor) return;
    await changeSections(current => sectionEditor.mode === "assign"
      ? assignSection(current, sectionEditor.entryId, name)
      : sectionEditor.mode === "rename" ? renameSection(current, sectionEditor.name, name) : createSection(current, entryIds, name ?? ""));
    setCollapsedSections(new Set());
    setSectionEditor(null);
  };
  const shiftSection = (key: string, direction: -1 | 1) => {
    void changeSections(current => moveSection(current, key, direction)).catch(e => AppAlert.alert("Could not reorder section", String(e)));
  };

  const renderEntry = ({
    item,
    drag,
    isActive,
  }: RenderItemParams<SetlistEntryWithMusic>) => {
    const group = groupByEntry.get(item.id);
    const first = group?.entries[0]?.id === item.id;
    const collapsed = !!group && collapsedSections.has(group.key);
    const groupIndex = group ? sections.indexOf(group) : -1;
    return (
      <View>
      {hasSections && group && first && (
        <View style={[styles.sectionHeader, { backgroundColor: colors.surfaceSecondary }]}>
          <TouchableOpacity style={styles.sectionTitleButton} accessibilityRole="button" accessibilityState={{ expanded: !collapsed }}
            onPress={() => setCollapsedSections(old => { const next = new Set(old); if (next.has(group.key)) next.delete(group.key); else next.add(group.key); return next; })}>
            <Ionicons name={collapsed ? "chevron-forward" : "chevron-down"} size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>{group.name ?? "Unsectioned"}</Text>
              <Text style={{ color: colors.secondaryText, fontSize: 12 }}>{group.entries.length} {group.entries.length === 1 ? "score" : "scores"}</Text>
            </View>
          </TouchableOpacity>
          {group.name !== null && <TouchableOpacity style={styles.sectionIcon} accessibilityRole="button" accessibilityLabel={`Edit section ${group.name}`} onPress={() => setSectionEditor({ mode: "rename", name: group.name! })}><Ionicons name="create-outline" size={20} color={colors.accent} /></TouchableOpacity>}
          <TouchableOpacity style={styles.sectionIcon} disabled={groupIndex === 0} accessibilityRole="button" accessibilityLabel="Move section up" onPress={() => shiftSection(group.key, -1)}><Ionicons name="arrow-up" size={20} color={groupIndex === 0 ? colors.tertiaryText : colors.accent} /></TouchableOpacity>
          <TouchableOpacity style={styles.sectionIcon} disabled={groupIndex === sections.length - 1} accessibilityRole="button" accessibilityLabel="Move section down" onPress={() => shiftSection(group.key, 1)}><Ionicons name="arrow-down" size={20} color={groupIndex === sections.length - 1 ? colors.tertiaryText : colors.accent} /></TouchableOpacity>
        </View>
      )}
      {!collapsed && <SetlistEntryCard
        entry={item}
        dragDisabled={hasCollapsed}
        onSection={() => setSectionEditor({ mode: "assign", entryId: item.id })}

        index={
          entryIndices.get(item.id) ?? 0
        }

        isActive={isActive}

        onDrag={() => {
          if (!hasCollapsed && !entryMutation.current && !dragActive.current && entriesRef.current.length > 1) {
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
      />}
      </View>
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
              "This removes the setlist from all folders. If synced, the deletion is sent to other devices. The scores in your library are not deleted."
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

          onAddToPractice={()=>navigation.navigate("Practice",{addSetlistId:setlistId})}
          onCreateEvent={()=>navigation.push("Practice",{createEvent:{setlistId}})}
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
          data={visibleEntries}

          keyExtractor={entryKeyExtractor}

          renderItem={renderEntry}

          onDragBegin={() => {
            dragActive.current = true;
            orderRevision.current++;
          }}
          onDragEnd={handleDragEnd}
          activationDistance={8}
          autoscrollThreshold={36}
          autoscrollSpeed={70}
          animationConfig={ENTRY_DRAG_ANIMATION}
          dragItemOverflow={false}
          removeClippedSubviews={false}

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
              onAddSection={() => setSectionEditor({ mode: "create" })}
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
      {sectionEditor && <SetlistSectionModal
        mode={sectionEditor.mode}
        current={sectionEditor.mode === "rename" ? sectionEditor.name : sectionEditor.mode === "assign" ? sectionName(entries.find(e => e.id === sectionEditor.entryId) ?? { id: -1 }) : null}
        entries={sectionEditor.mode === "create" ? entries.map(e => ({ id: e.id, title: e.entry_title?.trim() || e.music.metadata?.title?.trim() || e.music.title || "Untitled Score", section: sectionName(e) })) : undefined}
        names={sectionNames}
        onClose={() => setSectionEditor(null)}
        onSave={saveSection}
      />}
      {renderDialog()}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginBottom: 10, borderRadius: 10, paddingLeft: 10, paddingRight: 4, gap: 0 },
  sectionTitleButton: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 7, minHeight: 54 },
  sectionIcon: { width: 36, minHeight: 44, alignItems: "center", justifyContent: "center" },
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
