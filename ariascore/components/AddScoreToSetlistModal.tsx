import { AppAlert } from "../utils/appAlert";
import SavedSectionsPicker from "./sections/SavedSectionsPicker";
import { useAppTheme } from "../utils/theme/useAppTheme";
import {
  FlatList,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Ionicons } from "@expo/vector-icons";

import {
  MusicItemWithAllData,
} from "../types";

export type ExcerptToAdd = {
  musicId: number;
  entryTitle: string | null;
  startPage: number;
  endPage: number;
};

interface AddScoreToSetlistModalProps {
  visible: boolean;

  scores: MusicItemWithAllData[];

  onClose: () => void;

  onAddFullScores: (
    selectedIds: number[]
  ) => Promise<void> | void;

  onAddExcerpt: (
    excerpt: ExcerptToAdd
  ) => Promise<void> | void;
}

const scoreTitle = (score: MusicItemWithAllData) =>
  score.metadata?.title?.trim() || score.title?.trim() || "Untitled Score";

const alphabet = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const titleGroup = (score: MusicItemWithAllData) => {
  const initial = scoreTitle(score).normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return /^[A-Z]$/.test(initial) ? initial : "#";
};

type ExcerptDraft = {
  musicId: number;
  scoreTitle: string;
  entryTitle: string;
  startPage: string;
  endPage: string;
};


const AddScoreToSetlistModal = ({
  visible,
  scores,
  onClose,
  onAddFullScores,
  onAddExcerpt,
}: AddScoreToSetlistModalProps) => {
  const { colors } = useAppTheme();
  const listRef = useRef<FlatList<MusicItemWithAllData & { id: number }>>(null);
  const indexHeight = useRef(1);
  const lastLetter = useRef<string | null>(null);
  const [
    searchText,
    setSearchText,
  ] = useState("");

  const [
    selectedIds,
    setSelectedIds,
  ] = useState<number[]>([]);

  const [
    excerptEditor,
    setExcerptEditor,
  ] = useState<ExcerptDraft | null>(
    null
  );

  const [
    busy,
    setBusy,
  ] = useState(false);

  useEffect(() => {
    if (visible) {
      return;
    }

    setSearchText("");
    setSelectedIds([]);
    setExcerptEditor(null);
    setBusy(false);
  }, [visible]);

  const availableScores =
    useMemo(() => {
      const query =
        searchText
          .trim()
          .toLowerCase();

      return scores
        .filter(
          (
            score
          ): score is MusicItemWithAllData & {
            id: number;
          } =>
            typeof score.id === "number"
        )
        .filter((score) => {
          if (!query) {
            return true;
          }

          const title = (
            score.metadata?.title ??
            score.title ??
            ""
          ).toLowerCase();

          const creator = (
            score.metadata?.composer ??
            score.metadata?.editor ??
            score.metadata?.publisher ??
            ""
          ).toLowerCase();

          return (
            title.includes(query) ||
            creator.includes(query)
          );
        })
        .sort((a, b) =>
          alphabet.indexOf(titleGroup(a)) - alphabet.indexOf(titleGroup(b)) ||
          scoreTitle(a).localeCompare(scoreTitle(b), undefined, { sensitivity: "base", numeric: true }) ||
          a.id - b.id
        );
    }, [
      scores,
      searchText,
    ]);

  const letterOffsets = useMemo(() => {
    const offsets = new Map<string, number>();
    availableScores.forEach((score, index) => {
      const letter = titleGroup(score);
      if (!offsets.has(letter)) offsets.set(letter, index);
    });
    return offsets;
  }, [availableScores]);

  const jumpToLetter = (letter: string) => {
    const index = letterOffsets.get(letter);
    if (index === undefined || lastLetter.current === letter) return;
    lastLetter.current = letter;
    listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0 });
  };

  const scrubIndex = (y: number) => {
    const i = Math.max(0, Math.min(alphabet.length - 1, Math.floor(y / indexHeight.current * alphabet.length)));
    jumpToLetter(alphabet[i]);
  };

  useEffect(() => {
    lastLetter.current = null;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [searchText, visible]);

  const toggleScore = (
    id: number
  ) => {
    if (busy) {
      return;
    }

    setSelectedIds((previous) => {
      const isSelected =
        previous.includes(id);

      if (
        isSelected &&
        excerptEditor?.musicId === id
      ) {
        setExcerptEditor(null);
      }

      return isSelected
        ? previous.filter(
            existingId =>
              existingId !== id
          )
        : [
            ...previous,
            id,
          ];
    });
  };

  const resetAndClose = () => {
    if (busy) {
      return;
    }

    setSelectedIds([]);
    setSearchText("");
    setExcerptEditor(null);

    onClose();
  };

  const handleAddFullScores =
    async () => {
      if (
        selectedIds.length === 0 ||
        busy
      ) {
        return;
      }

      setBusy(true);

      try {
        await onAddFullScores(
          selectedIds
        );

        setSelectedIds([]);
        setSearchText("");
        setExcerptEditor(null);
      } catch (error) {
        console.error(
          "Failed to add full scores:",
          error
        );

        AppAlert.alert(
          "Error",
          "Failed to add the selected scores."
        );
      } finally {
        setBusy(false);
      }
    };

  const handleAddExcerpt =
    async () => {
      if (
        !excerptEditor ||
        busy
      ) {
        return;
      }

      const startPageText =
        excerptEditor.startPage.trim();

      const endPageText =
        excerptEditor.endPage.trim();

      const startPage =
        Number(startPageText);

      if (
        startPageText === "" ||
        !Number.isInteger(startPage) ||
        startPage < 1
      ) {
        AppAlert.alert(
          "Invalid start page",
          "Start page must be a positive whole number."
        );

        return;
      }

      let endPage = startPage;

      if (endPageText !== "") {
        const parsedEndPage =
          Number(endPageText);

        if (
          !Number.isInteger(
            parsedEndPage
          ) ||
          parsedEndPage < 1
        ) {
          AppAlert.alert(
            "Invalid end page",
            "End page must be a positive whole number."
          );

          return;
        }

        endPage = parsedEndPage;
      }

      if (endPage < startPage) {
        AppAlert.alert(
          "Invalid page range",
          "The end page cannot be before the start page."
        );

        return;
      }

      setBusy(true);

      try {
        const addedMusicId =
          excerptEditor.musicId;

        await onAddExcerpt({
          musicId:
            addedMusicId,

          entryTitle:
            excerptEditor
              .entryTitle
              .trim() ||
            null,

          startPage,
          endPage,
        });

        /*
         * Adding an excerpt consumes the
         * selection for this score so it
         * is not still queued to be added
         * as a full-score occurrence.
         */
        setSelectedIds((previous) =>
          previous.filter(
            id =>
              id !== addedMusicId
          )
        );

        setExcerptEditor(null);
      } catch (error) {
        console.error(
          "Failed to add excerpt:",
          error
        );

        AppAlert.alert(
          "Error",
          "Failed to add excerpt."
        );
      } finally {
        setBusy(false);
      }
    };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={
        resetAndClose
      }
    >
      <View
        style={{
          flex: 1,
          backgroundColor:
            colors.overlay,
          justifyContent:
            "center",
          padding: 20,
        }}
      >
        <View
          style={{
            backgroundColor:
              colors.elevated,
            borderRadius: 16,
            maxHeight: "84%",
            padding: 20,
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection:
                "row",
              justifyContent:
                "space-between",
              alignItems:
                "flex-start",
              marginBottom: 14,
            }}
          >
            <View
              style={{
                flex: 1,
                marginRight: 12,
              }}
            >
              <Text
                style={{
                  fontSize: 22,
                  fontWeight: "600",
                  color: colors.text,
                }}
              >
                Add Scores
              </Text>

              <Text
                style={{
                  fontSize: 13,
                  color: colors.secondaryText,
                  marginTop: 4,
                }}
              >
                Add full scores or
                create page excerpts.
                Scores may appear more
                than once.
              </Text>
            </View>

            <TouchableOpacity
              onPress={
                resetAndClose
              }
              disabled={busy}
              style={{
                padding: 4,
              }}
            >
              <Ionicons
                name="close"
                size={26}
                color={
                  colors.accent
                }
              />
            </TouchableOpacity>
          </View>

          {/* Search */}
          <TextInput
            cursorColor={colors.accent}
            selectionColor={colors.accent}
            placeholderTextColor={colors.tertiaryText}
            placeholder="Search scores..."
            value={searchText}
            onChangeText={
              setSearchText
            }
            editable={!busy}
            style={{ color: colors.text, backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor:
                colors.border,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
              marginBottom: 12,
              fontSize: 16,
            }}
          />

          {/* Score list and independent alphabet index */}
          <View style={{ flexDirection: "row", flexShrink: 1, height: excerptEditor ? 260 : 420 }}>
          <FlatList
            ref={listRef}
            showsVerticalScrollIndicator
            getItemLayout={(_, index) => ({ length: 64, offset: 64 * index, index })}
            data={
              availableScores
            }
            keyExtractor={(item) =>
              item.id.toString()
            }
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            renderItem={({
              item,
            }) => {
              const id =
                item.id;

              const selected =
                selectedIds.includes(
                  id
                );

              const title =
                item.metadata
                  ?.title
                  ?.trim() ||
                item.title?.trim() ||
                "Untitled Score";

              const creator =
                item.metadata
                  ?.composer
                  ?.trim() ||
                item.metadata
                  ?.editor
                  ?.trim() ||
                item.metadata
                  ?.publisher
                  ?.trim() ||
                "Unknown";

              const pageCount =
                item.metadata
                  ?.page_count;

              return (
                <View
                  style={{
                    flexDirection:
                      "row",
                    alignItems:
                      "center",
                    height: 64,
                    paddingVertical: 8,
                    borderBottomWidth:
                      1,
                    borderBottomColor:
                      colors.separator,
                  }}
                >
                  {/* Full-score selector */}
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() =>
                      toggleScore(
                        id
                      )
                    }
                    style={{
                      flexDirection:
                        "row",
                      alignItems:
                        "center",
                      flex: 1,
                    }}
                  >
                    <Ionicons
                      name={
                        selected
                          ? "checkbox"
                          : "square-outline"
                      }
                      size={24}
                      color={
                        colors.accent
                      }
                    />

                    <View
                      style={{
                        marginLeft: 12,
                        flex: 1,
                      }}
                    >
                      <Text
                        numberOfLines={
                          1
                        }
                        style={{
                          fontSize: 16,
                          fontWeight:
                            "600",
                          color:
                            colors.text,
                        }}
                      >
                        {title}
                      </Text>

                      <Text
                        numberOfLines={
                          1
                        }
                        style={{
                          color:
                            colors.secondaryText,
                          marginTop: 2,
                          fontSize: 13,
                        }}
                      >
                        {creator}
                        {typeof pageCount ===
                        "number"
                          ? ` · ${pageCount} pages`
                          : ""}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Add excerpt */}
                  <TouchableOpacity
                    disabled={
                      busy ||
                      !selected
                    }
                    onPress={() =>
                      setExcerptEditor({
                        musicId: id,
                        scoreTitle:
                          title,
                        entryTitle:
                          "",
                        startPage:
                          "",
                        endPage:
                          "",
                      })
                    }
                    style={{
                      flexDirection:
                        "row",
                      alignItems:
                        "center",
                      marginLeft: 10,
                      paddingHorizontal:
                        8,
                      paddingVertical:
                        8,
                      opacity:
                        selected
                          ? 1
                          : 0.4,
                    }}
                  >
                    <Ionicons
                      name="copy-outline"
                      size={18}
                      color={
                        selected
                          ? colors.accent
                          : colors.tertiaryText
                      }
                    />

                    <Text
                      style={{
                        marginLeft: 5,
                        color:
                          selected
                            ? colors.accent
                            : colors.tertiaryText,
                        fontWeight:
                          "600",
                        fontSize: 14,
                      }}
                    >
                      Excerpt
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            }}
            ListEmptyComponent={
              <Text
                style={{
                  color:
                    colors.secondaryText,
                  textAlign:
                    "center",
                  padding: 20,
                }}
              >
                No scores found.
              </Text>
            }
          />
          <View
            style={{ width: 30, marginLeft: 4, justifyContent: "space-between" }}
            onLayout={event => { indexHeight.current = event.nativeEvent.layout.height || 1; }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={event => { lastLetter.current = null; scrubIndex(event.nativeEvent.locationY); }}
            onResponderMove={event => scrubIndex(event.nativeEvent.locationY)}
            onResponderRelease={() => { lastLetter.current = null; }}
            onResponderTerminate={() => { lastLetter.current = null; }}
          >
            {alphabet.map(letter => (
              <View key={letter} pointerEvents="none" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <Text allowFontScaling={false} style={{ fontSize: excerptEditor ? 9 : 11, color: letterOffsets.has(letter) ? colors.accent : colors.tertiaryText }}>
                  {letter}
                </Text>
              </View>
            ))}
          </View>
          </View>

          {/* Excerpt editor */}
          {excerptEditor && (
            <View
              style={{
                marginTop: 14,
                padding: 14,
                borderWidth: 1,
                borderColor:
                  colors.border,
                borderRadius: 12,
                backgroundColor:
                  colors.surface,
              }}
            >
              <View
                style={{
                  flexDirection:
                    "row",
                  justifyContent:
                    "space-between",
                  alignItems:
                    "flex-start",
                }}
              >
                <View
                  style={{
                    flex: 1,
                    marginRight: 12,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight:
                        "700",
                      color:
                        colors.text,
                    }}
                  >
                    Add Excerpt
                  </Text>

                  <Text
                    numberOfLines={
                      1
                    }
                    style={{
                      fontSize: 13,
                      color:
                        colors.secondaryText,
                      marginTop: 2,
                    }}
                  >
                    {
                      excerptEditor.scoreTitle
                    }
                  </Text>
                </View>

                <TouchableOpacity
                  disabled={busy}
                  onPress={() =>
                    setExcerptEditor(
                      null
                    )
                  }
                >
                  <Ionicons
                    name="close"
                    size={22}
                    color={colors.secondaryText}
                  />
                </TouchableOpacity>
              </View>

              <SavedSectionsPicker key={excerptEditor.musicId} musicId={excerptEditor.musicId} disabled={busy} onSelect={(section,path)=>setExcerptEditor(current=>current?{...current,entryTitle:path,startPage:String(section.startPage),endPage:String(section.endPage)}:current)}/>
              {/* Optional title */}
              <View
                style={{
                  marginTop: 12,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    color:
                      colors.secondaryText,
                    marginBottom: 4,
                  }}
                >
                  Name
                </Text>

                <TextInput
                  cursorColor={colors.accent}
                  selectionColor={colors.accent}
                  placeholderTextColor={colors.tertiaryText}
                  value={
                    excerptEditor.entryTitle
                  }
                  editable={!busy}
                  onChangeText={(
                    value
                  ) =>
                    setExcerptEditor(
                      (
                        previous
                      ) =>
                        previous
                          ? {
                              ...previous,
                              entryTitle:
                                value,
                            }
                          : null
                    )
                  }
                  placeholder="e.g. Kyrie"
                  style={{ color: colors.text,
                    borderWidth: 1,
                    borderColor:
                      colors.border,
                    borderRadius: 8,
                    backgroundColor:
                      colors.surface,
                    paddingHorizontal:
                      10,
                    paddingVertical:
                      9,
                  }}
                />
              </View>

              {/* Page range */}
              <View
                style={{
                  flexDirection:
                    "row",
                  gap: 12,
                  marginTop: 12,
                }}
              >
                {/* Start page */}
                <View
                  style={{
                    flex: 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      color:
                        colors.secondaryText,
                      marginBottom: 4,
                    }}
                  >
                    Start page
                  </Text>

                  <TextInput
                    cursorColor={colors.accent}
                    selectionColor={colors.accent}
                    placeholderTextColor={colors.tertiaryText}
                    keyboardType="number-pad"
                    editable={!busy}
                    value={
                      excerptEditor.startPage
                    }
                    onChangeText={(
                      value
                    ) =>
                      setExcerptEditor(
                        (
                          previous
                        ) =>
                          previous
                            ? {
                                ...previous,
                                startPage:
                                  value,
                              }
                            : null
                      )
                    }
                    placeholder="1"
                    style={{ color: colors.text,
                      borderWidth: 1,
                      borderColor:
                        colors.border,
                      borderRadius: 8,
                      backgroundColor:
                        colors.surface,
                      paddingHorizontal:
                        10,
                      paddingVertical:
                        9,
                    }}
                  />
                </View>

                {/* End page */}
                <View
                  style={{
                    flex: 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      color:
                        colors.secondaryText,
                      marginBottom: 4,
                    }}
                  >
                    End page (optional)
                  </Text>

                  <TextInput
                    cursorColor={colors.accent}
                    selectionColor={colors.accent}
                    placeholderTextColor={colors.tertiaryText}
                    keyboardType="number-pad"
                    editable={!busy}
                    value={
                      excerptEditor.endPage
                    }
                    onChangeText={(
                      value
                    ) =>
                      setExcerptEditor(
                        (
                          previous
                        ) =>
                          previous
                            ? {
                                ...previous,
                                endPage:
                                  value,
                              }
                            : null
                      )
                    }
                    placeholder="Same as start"
                    style={{ color: colors.text,
                      borderWidth: 1,
                      borderColor:
                        colors.border,
                      borderRadius: 8,
                      backgroundColor:
                        colors.surface,
                      paddingHorizontal:
                        10,
                      paddingVertical:
                        9,
                    }}
                  />

                  <Text
                    style={{
                      fontSize: 11,
                      color:
                        colors.tertiaryText,
                      marginTop: 4,
                    }}
                  >
                    Leave blank for a
                    single-page excerpt.
                  </Text>
                </View>
              </View>

              {/* Excerpt actions */}
              <View
                style={{
                  flexDirection:
                    "row",
                  justifyContent:
                    "flex-end",
                  alignItems:
                    "center",
                  gap: 16,
                  marginTop: 14,
                }}
              >
                <TouchableOpacity
                  disabled={busy}
                  onPress={() =>
                    setExcerptEditor(
                      null
                    )
                  }
                >
                  <Text
                    style={{
                      color:
                        colors.secondaryText,
                      fontSize: 15,
                    }}
                  >
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={busy}
                  onPress={() =>
                    void handleAddExcerpt()
                  }
                >
                  <Text
                    style={{
                      color:
                        colors.accent,
                        fontWeight:
                        "700",
                      fontSize: 15,
                      opacity:
                        busy
                          ? 0.6
                          : 1,
                    }}
                  >
                    {busy
                      ? "Adding..."
                      : "Add Excerpt"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Footer */}
          <View
            style={{
              flexDirection: "row",
              justifyContent:
                "flex-end",
              alignItems:
                "center",
              marginTop: 16,
            }}
          >
            <TouchableOpacity
              onPress={
                resetAndClose
              }
              disabled={busy}
              style={{
                marginRight:
                  excerptEditor
                    ? 0
                    : 16,
              }}
            >
              <Text
                style={{
                  fontSize: 16,
                  color:
                    colors.secondaryText,
                  paddingHorizontal:
                    16,
                  paddingVertical:
                    10,
                }}
              >
                Cancel
              </Text>
            </TouchableOpacity>

            {/*
             * Do not show the full-score
             * action while configuring an
             * excerpt. This prevents the
             * selected score from looking
             * as though it still needs to
             * be added separately.
             */}
            {!excerptEditor && (
              <TouchableOpacity
                onPress={() =>
                  void handleAddFullScores()
                }
                disabled={
                  selectedIds.length ===
                    0 ||
                  busy
                }
                style={{
                  backgroundColor:
                    selectedIds.length ===
                      0 ||
                    busy
                      ? colors.surfaceSecondary
                      : colors.accent,
                  paddingHorizontal:
                    16,
                  paddingVertical:
                    10,
                  borderRadius: 8,
                }}
              >
                <Text
                  style={{
                    color: selectedIds.length === 0 || busy ? colors.disabledText : colors.onAccent,
                    fontWeight: "600",
                  }}
                >
                  {busy &&
                  selectedIds.length >
                    0
                    ? "Adding..."
                    : `Add Full Scores (${selectedIds.length})`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AddScoreToSetlistModal;