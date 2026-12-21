import ScreenGuide, {GuideTarget} from "../components/ScreenGuide";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Alert,
  Keyboard,
  RefreshControl,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type FlatListProps,
} from "react-native";

import { Ionicons, Feather } from "@expo/vector-icons";

import {
  RouteProp,
  useFocusEffect,
  useNavigation,
  useRoute,
} from "@react-navigation/native";

import {
  NativeStackNavigationProp,
} from "@react-navigation/native-stack";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import type {
  RootStackParamList,
  MusicItemWithAllData,
} from "../types";

import {
  useAppTheme,
} from "../utils/theme/useAppTheme";

import {
  UploadLocalPDF,
} from "../utils/fileUtils";

import {
  getMusicWithAllData,
  deleteMusic,
  toggleMusicFavourite,
} from "../utils/database";

import MusicItemCard from "../components/MusicItemCard";
import LibraryScoreExportModal from "../components/library/LibraryScoreExportModal";
import DeleteModal from "../components/DeleteModal";

import LibraryHeader from "../components/library/LibraryHeader";
import LibraryTabs from "../components/library/LibraryTabs";
import LibrarySearchBar from "../components/library/LibrarySearchBar";
import LibraryBrowseMenu from "../components/library/LibraryBrowseMenu";
import LibraryBrowseSidebar from "../components/library/LibraryBrowseSidebar";
import LibrarySortMenu from "../components/library/LibrarySortMenu";
import LibraryFilterMenu from "../components/library/LibraryFilterMenu";
import LibraryAlphabetIndex from "../components/library/LibraryAlphabetIndex";
import LibraryEmptyState from "../components/library/LibraryEmptyState";

import type {
  LibraryCollection,
  LibraryBrowseSelection,
  LibraryQuery,
} from "../utils/library/types";

import {
  createDefaultLibraryQuery,
  createEmptyLibraryFilters,
  DEFAULT_LIBRARY_SORT,
  DEFAULT_RECENT_SORT,
} from "../utils/library/types";

import {
  buildAllLibraryCategories,
} from "../utils/library/categories";

import {
  filterByCollection,
  getActiveFilterCount,
  hasActiveLibraryFilters,
} from "../utils/library/filters";

import {
  processLibraryMusic,
  isAlphabeticalSort,
} from "../utils/library/sorting";

import {
  buildLibraryLayout,
  LIBRARY_CARD_SPACING,
  LIBRARY_LIST_TOP_PADDING,
  LIBRARY_LIST_BOTTOM_PADDING,
  type LibraryRow,
} from "../utils/library/layout";

import {
  getCachedCatalogue,
} from "../utils/library/cache";

type LibraryNavigation =
  NativeStackNavigationProp<
    RootStackParamList,
    "Library"
  >;

type LibraryRoute =
  RouteProp<
    RootStackParamList,
    "Library"
  >;

const SIDEBAR_BREAKPOINT = 700;

const LibraryScreen = () => {
  const [exportItem, setExportItem] = useState<MusicItemWithAllData | null>(null);
  const navigation =
    useNavigation<LibraryNavigation>();

  const route =
    useRoute<LibraryRoute>();

  const { colors } = useAppTheme();

  const insets =
    useSafeAreaInsets();

  const { width, fontScale } =
    useWindowDimensions();

  // -----------------------------
  // Library state
  // -----------------------------

  const [musicList, setMusicList] =
    useState<MusicItemWithAllData[]>(
      () => getCachedCatalogue() ?? []
    );

  const [loading, setLoading] =
    useState(
      () => getCachedCatalogue() === null
    );

  const [refreshing, setRefreshing] =
    useState(false);

  const [libraryQuery, setLibraryQuery] =
    useState<LibraryQuery>(() =>
      createDefaultLibraryQuery(
        route.params?.initialFilter ??
          "all"
      )
    );

  const [searchOpen, setSearchOpen] =
    useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(
    () => width >= SIDEBAR_BREAKPOINT
  );

  // -----------------------------
  // Deletion state
  // -----------------------------

  const [deletedMusicId, setDeletedMusicId] =
    useState<number | undefined>();

  const [showDeleteForm, setShowDeleteForm] =
    useState(false);

  // -----------------------------
  // Favourites state
  // -----------------------------

  const favouriteRequests = useRef(
    new Set<number>()
  );

  const [
    busyFavouriteIds,
    setBusyFavouriteIds,
  ] = useState<number[]>([]);

  // -----------------------------
  // List navigation
  // -----------------------------

  const listRef = useRef<FlatList<LibraryRow>>(null);
  const [listHeight, setListHeight] = useState(0);

  // -----------------------------
  // Responsive layout
  // -----------------------------

  const sidebarAvailable =
    width >= SIDEBAR_BREAKPOINT;

  const showSidebar =
    sidebarAvailable && sidebarOpen;

  const sidebarWidth = Math.min(
    300,
    Math.max(240, width * 0.25)
  );

  // -----------------------------
  // Navigation configuration
  // -----------------------------

  useEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  // -----------------------------
  // Load music
  // -----------------------------

  const loadMusic = useCallback(
    async () => {
      try {
        const startedAt = performance.now();

        const results =
          await getMusicWithAllData();

        console.log(
          `[Library] Loaded ${results.length} scores in ${
            Math.round(performance.now() - startedAt)
          }ms`
        );

        setMusicList(results);
      } catch (error) {
        console.error(
          "Failed to load music:",
          error
        );

        Alert.alert(
          "Library",
          "Unable to load your music library."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      void loadMusic();
    }, [loadMusic])
  );

  const refreshMusicList =
    useCallback(async () => {
      setRefreshing(true);

      try {
        await loadMusic();
      } finally {
        setRefreshing(false);
      }
    }, [loadMusic]);

  // -----------------------------
  // Dashboard collection navigation
  // -----------------------------

  useEffect(() => {
    const initialFilter =
      route.params?.initialFilter;

    if (!initialFilter) return;

    setLibraryQuery(
      createDefaultLibraryQuery(
        initialFilter
      )
    );

    setSearchOpen(false);

    navigation.setParams({
      initialFilter: undefined,
    });
  }, [
    route.params?.initialFilter,
    navigation,
  ]);

  // -----------------------------
  // Pending external PDF import
  // -----------------------------

  useEffect(() => {
    const pendingImport =
      route.params?.pendingImport;

    if (!pendingImport) return;

    const filename =
      pendingImport.originalFilename ??
      "Imported PDF.pdf";

    const title =
      filename.replace(/\.pdf$/i, "");

    navigation.setParams({
      pendingImport: undefined,
    });

    navigation.navigate("Metadata", {
      mode: "add",
      pdfUri: pendingImport.uri,
      initialTitle: title,
      originalFilename: filename,
    });
  }, [
    route.params?.pendingImport,
    navigation,
  ]);

  // -----------------------------
  // Derived catalogue data
  // -----------------------------

  const collectionMusic = useMemo(
    () =>
      filterByCollection(
        musicList,
        libraryQuery.collection
      ),
    [
      musicList,
      libraryQuery.collection,
    ]
  );

  const browseCategories = useMemo(
    () =>
      buildAllLibraryCategories(
        collectionMusic
      ),
    [collectionMusic]
  );

  const filterCategories = useMemo(
    () =>
      buildAllLibraryCategories(
        musicList
      ),
    [musicList]
  );

  const {
    items: filteredMusic,
    sections,
    availableLetters,
  } = useMemo(
    () =>
      processLibraryMusic(
        musicList,
        libraryQuery
      ),
    [musicList, libraryQuery]
  );

  const layout = useMemo(
    () => buildLibraryLayout(sections, fontScale),
    [sections, fontScale]
  );

  const activeFilterCount =
    getActiveFilterCount(
      libraryQuery.filters
    );

  const hasFilters =
    hasActiveLibraryFilters(
      libraryQuery.filters
    );

  const selectedCategory =
    libraryQuery.browseSelection
      ? filterCategories[
          libraryQuery.browseSelection.type
        ].find(
          category =>
            category.value ===
            libraryQuery.browseSelection
              ?.value
        )
      : undefined;

  const selectedCategoryLabel =
    selectedCategory?.label ??
    libraryQuery.browseSelection?.value;

  const showAlphabetIndex =
    isAlphabeticalSort(
      libraryQuery.sort
    ) &&
    availableLetters.length > 0;

  // Leave enough room below the final scrubber destination to align it at the top.
  const lastLetter = availableLetters[availableLetters.length - 1];
  const lastLetterIndex = layout.headerIndices.get(lastLetter);
  const bottomPadding = showAlphabetIndex && lastLetterIndex !== undefined
    ? Math.max(
        LIBRARY_LIST_BOTTOM_PADDING,
        listHeight - (layout.endOffset - layout.frames[lastLetterIndex].offset)
      )
    : LIBRARY_LIST_BOTTOM_PADDING;

  // -----------------------------
  // Collection and query handlers
  // -----------------------------

  const handleCollectionChange = (
    collection: LibraryCollection
  ) => {
    setLibraryQuery(previous => {
      if (
        previous.collection ===
        collection
      ) {
        return previous;
      }

      return {
        ...previous,

        collection,

        browseSelection: null,

        sort:
          collection === "recent"
            ? { ...DEFAULT_RECENT_SORT }
            : { ...DEFAULT_LIBRARY_SORT },
      };
    });
  };

  const handleToggleSearch = () => {
    if (searchOpen) {
      Keyboard.dismiss();

      setLibraryQuery(previous => ({
        ...previous,
        searchQuery: "",
      }));

      setSearchOpen(false);
    } else {
      setSearchOpen(true);
    }
  };

  const handleSearchChange = (
    searchQuery: string
  ) => {
    setLibraryQuery(previous => ({
      ...previous,
      searchQuery,
    }));
  };

  const handleBrowseChange = (
    browseSelection:
      LibraryBrowseSelection | null
  ) => {
    setLibraryQuery(previous => ({
      ...previous,
      browseSelection,
    }));
  };

  const handleClearFilters = () => {
    setLibraryQuery(previous => ({
      ...previous,
      filters:
        createEmptyLibraryFilters(),
    }));
  };

  const handleClearSearch = () => {
    setLibraryQuery(previous => ({
      ...previous,
      searchQuery: "",
    }));
  };

  const handleResetView = () => {
    setLibraryQuery(previous => ({
      ...previous,

      browseSelection: null,

      filters:
        createEmptyLibraryFilters(),

      searchQuery: "",
    }));
  };

  // -----------------------------
  // Import
  // -----------------------------

  const handleImport = async () => {
    try {
      const file =
        await UploadLocalPDF();

      if (!file) return;

      const rawTitle =
        file.originalFilename
          .split("/")
          .pop() || "Untitled";

      const title =
        rawTitle.replace(/\.pdf$/i, "");

      navigation.navigate("Metadata", {
        mode: "add",
        pdfUri: file.uri,
        initialTitle: title,
        originalFilename:
          file.originalFilename,
      });
    } catch (error) {
      console.error(
        "PDF import failed:",
        error
      );

      Alert.alert(
        "Import Score",
        "Unable to import the selected PDF."
      );
    }
  };

  // -----------------------------
  // Open score
  // -----------------------------

  useEffect(() => {
    if (!route.params?.startImport) return;
    navigation.setParams({ startImport: undefined });
    void handleImport();
  }, [route.params?.startImport, navigation]);

  const openPDF = (
    item: MusicItemWithAllData
  ) => {
    if (!item.uri || item.id == null) {
      return;
    }

    Keyboard.dismiss();

    navigation.navigate("Reader", {
      uri: item.uri,
      musicId: item.id,
      origin: "library",
    });
  };

  // -----------------------------
  // Delete score
  // -----------------------------

  const handleDelete = async (id: number) => {
    try {
      await deleteMusic(id);
      await loadMusic();
    } catch (error) {
      console.error(
        "Failed to delete score:",
        error
      );

      Alert.alert(
        "Delete Score",
        "Unable to delete the selected score."
      );
    }
  };

  const handleConfirmDelete =
    async () => {
      if (deletedMusicId == null) {
        return;
      }

      try {
        await deleteMusic(
          deletedMusicId
        );

        setShowDeleteForm(false);
        setDeletedMusicId(undefined);

        await loadMusic();
      } catch (error) {
        console.error(
          "Failed to delete score:",
          error
        );

        Alert.alert(
          "Delete Score",
          "Unable to delete the selected score."
        );
      }
    };

  // -----------------------------
  // Toggle favourite
  // -----------------------------

  const handleToggleFavourite =
    async (
      musicId: number | undefined
    ) => {
      if (
        musicId == null ||
        favouriteRequests.current.has(
          musicId
        )
      ) {
        return;
      }

      favouriteRequests.current.add(
        musicId
      );

      setBusyFavouriteIds(previous => [
        ...previous,
        musicId,
      ]);

      try {
        const isFavourite =
          await toggleMusicFavourite(
            musicId
          );

        setMusicList(previous =>
          previous.map(item =>
            item.id === musicId
              ? {
                  ...item,

                  is_favourite:
                    isFavourite
                      ? 1
                      : 0,
                }
              : item
          )
        );
      } catch (error) {
        console.error(
          "Failed to update favourite:",
          error
        );

        Alert.alert(
          "Favourites",
          "Unable to update favourite status."
        );
      } finally {
        favouriteRequests.current.delete(
          musicId
        );

        setBusyFavouriteIds(previous =>
          previous.filter(
            id => id !== musicId
          )
        );
      }
    };

  // -----------------------------
  // Alphabetical navigation
  // -----------------------------

  const scrollToLetter = useCallback(
    (letter: string) => {
      const index =
        layout.headerIndices.get(letter);

      if (index === undefined) {
        return;
      }

      const frame = layout.frames[index];

      listRef.current?.scrollToOffset({
        offset: frame.offset,
        animated: true,
      });
    },
    [layout]
  );

  const getItemLayout = useCallback<
    NonNullable<FlatListProps<LibraryRow>["getItemLayout"]>
  >((_, index) => layout.frames[index], [layout]);

  // -----------------------------
  // Render score
  // -----------------------------

  const renderMusicItem = (item: MusicItemWithAllData) => (
    <MusicItemCard
      item={item}
      libraryHeight={layout.cardHeight}

      onOpen={() => openPDF(item)}

      onDelete={() => {
        if (item.id != null) {
          handleDelete(item.id);
        }
      }}

      onShare={() => setExportItem(item)}

      onToggleFavourite={
        item.id != null
          ? () =>
              handleToggleFavourite(
                item.id
              )
          : undefined
      }

      favouriteBusy={
        item.id != null &&
        busyFavouriteIds.includes(
          item.id
        )
      }
    />
  );

  // -----------------------------
  // Active browsing/filter summary
  // -----------------------------

  const renderActiveSelection =
    () => {
      if (
        !libraryQuery.browseSelection &&
        !hasFilters
      ) {
        return null;
      }

      return (
        <View
          style={[
            styles.selectionBar,
            {
              borderBottomColor:
                colors.separator,
            },
          ]}
        >
          <View
            style={styles.selectionChips}
          >
            {libraryQuery.browseSelection && (
              <TouchableOpacity
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Clear browsing category"

                onPress={() =>
                  handleBrowseChange(null)
                }

                style={[
                  styles.selectionChip,
                  {
                    backgroundColor:
                      colors.selectedBackground,
                  },
                ]}
              >
                <Ionicons
                  name="albums-outline"
                  size={15}
                  color={colors.accent}
                />

                <Text
                  numberOfLines={1}
                  style={[
                    styles.selectionChipText,
                    {
                      color: colors.accent,
                    },
                  ]}
                >
                  {selectedCategoryLabel}
                </Text>

                <Ionicons
                  name="close"
                  size={16}
                  color={colors.accent}
                />
              </TouchableOpacity>
            )}

            {hasFilters && (
              <TouchableOpacity
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Clear active filters"

                onPress={
                  handleClearFilters
                }

                style={[
                  styles.selectionChip,
                  {
                    backgroundColor:
                      colors.selectedBackground,
                  },
                ]}
              >
                <Ionicons
                  name="filter-outline"
                  size={15}
                  color={colors.accent}
                />

                <Text
                  style={[
                    styles.selectionChipText,
                    {
                      color: colors.accent,
                    },
                  ]}
                >
                  {activeFilterCount}{" "}
                  {activeFilterCount === 1
                    ? "filter"
                    : "filters"}
                </Text>

                <Ionicons
                  name="close"
                  size={16}
                  color={colors.accent}
                />
              </TouchableOpacity>
            )}
          </View>

          <Text
            style={[
              styles.resultCount,
              {
                color:
                  colors.secondaryText,
              },
            ]}
          >
            {filteredMusic.length}{" "}
            {filteredMusic.length === 1
              ? "score"
              : "scores"}
          </Text>
        </View>
      );
    };

  // -----------------------------
  // Screen
  // -----------------------------

  return (
    <ScreenGuide id="library" steps={[{"target":"import","title":"Import scores","body":"Add a PDF score from your device."},{"target":"search","title":"Find music","body":"Search your library for a score."},{"target":"sortMenu","title":"Sort your library","body":"Change the order in which scores appear."},{"target":"filterMenu","title":"Filter scores","body":"Narrow your collection using score metadata."},{"target":"collections","title":"Collections","body":"Switch between the available library collections."}]}>
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            colors.background,

          paddingBottom:
            insets.bottom,
        },
      ]}
    >
      <LibraryHeader
        onBack={() =>
          navigation.goBack()
        }

        onImport={handleImport}

        searchOpen={searchOpen}

        onToggleSearch={
          handleToggleSearch
        }

        browseMenu={
          !sidebarAvailable ? (
            <LibraryBrowseMenu
              categories={browseCategories}
              value={libraryQuery.browseSelection}
              onChange={handleBrowseChange}
            />
          ) : undefined
        }

        sortMenu={
          <LibrarySortMenu
            value={libraryQuery.sort}

            onChange={sort =>
              setLibraryQuery(
                previous => ({
                  ...previous,
                  sort,
                })
              )
            }
          />
        }

        filterMenu={
          <LibraryFilterMenu
            categories={
              filterCategories
            }

            value={
              libraryQuery.filters
            }

            onChange={filters =>
              setLibraryQuery(
                previous => ({
                  ...previous,
                  filters,
                })
              )
            }
          />
        }
      />

      <GuideTarget name="collections"><LibraryTabs
        value={
          libraryQuery.collection
        }

        onChange={
          handleCollectionChange
        }
      /></GuideTarget>

      <LibrarySearchBar
        visible={searchOpen}

        value={
          libraryQuery.searchQuery
        }

        onChangeText={
          handleSearchChange
        }

        resultCount={
          filteredMusic.length
        }
      />

      <View
        style={[
          styles.headerSeparator,
          {
            backgroundColor:
              colors.separator,
          },
        ]}
      />

      <View style={styles.content}>
        {showSidebar && (
          <LibraryBrowseSidebar
            categories={
              browseCategories
            }

            value={
              libraryQuery
                .browseSelection
            }

            totalScores={
              collectionMusic.length
            }

            onChange={
              handleBrowseChange
            }

            width={sidebarWidth}
          />
        )}

        {sidebarAvailable && (
          <TouchableOpacity
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={
              showSidebar
                ? "Collapse browse sidebar"
                : "Expand browse sidebar"
            }
            accessibilityState={{
              expanded: showSidebar,
            }}
            onPress={() =>
              setSidebarOpen(previous => !previous)
            }
            style={[
              styles.sidebarToggle,
              {
                left: showSidebar
                  ? sidebarWidth - StyleSheet.hairlineWidth
                  : 0,
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Feather
              name={showSidebar ? "chevron-left" : "chevron-right"}
              size={20}
              color={colors.secondaryText}
            />
          </TouchableOpacity>
        )}

        <View style={[styles.mainPanel, sidebarAvailable && {
          paddingTop: 40,
        },]}>
          {renderActiveSelection()}

          <View
            style={styles.listPanel}
            onLayout={({ nativeEvent }) => setListHeight(nativeEvent.layout.height)}
          >
            <FlatList<LibraryRow>
              ref={listRef}
              data={layout.rows}
              extraData={busyFavouriteIds}
              keyExtractor={row => row.key}
              getItemLayout={getItemLayout}
              stickyHeaderIndices={layout.stickyHeaderIndices}
              renderItem={({ item }) => item.type === "header" ? (
                <View
                  style={[
                    styles.sectionHeader,
                    {
                      height: layout.headerHeight,
                      backgroundColor: colors.background,
                    },
                  ]}
                >
                  <Text
                    accessibilityRole="header"
                    numberOfLines={1}
                    style={[styles.sectionTitle, { color: colors.secondaryText }]}
                  >
                    {item.title}
                  </Text>
                </View>
              ) : (
                <View style={styles.scoreRow}>
                  {renderMusicItem(item.score)}
                </View>
              )}
              contentInsetAdjustmentBehavior="never"
              automaticallyAdjustContentInsets={false}

              initialNumToRender={12}
              maxToRenderPerBatch={6}
              updateCellsBatchingPeriod={50}
              windowSize={5}

              keyboardShouldPersistTaps="handled"

              keyboardDismissMode="on-drag"

              showsVerticalScrollIndicator={!showAlphabetIndex}

              removeClippedSubviews={false}

              refreshControl={
                <RefreshControl
                  refreshing={refreshing}

                  onRefresh={
                    refreshMusicList
                  }

                  tintColor={
                    colors.accent
                  }

                  colors={[
                    colors.accent,
                  ]}

                  progressBackgroundColor={
                    colors.elevated
                  }
                />
              }

              contentContainerStyle={[
                styles.listContent,
                {
                  paddingBottom: bottomPadding,

                  paddingRight:
                    showAlphabetIndex ? 40 : 16,
                },
              ]}

              ListEmptyComponent={
                loading ? undefined : (
                  <LibraryEmptyState
                    collection={
                      libraryQuery
                        .collection
                    }

                    totalScores={
                      musicList.length
                    }

                    searchQuery={
                      libraryQuery
                        .searchQuery
                    }

                    hasFilters={
                      hasFilters
                    }

                    hasBrowseSelection={
                      libraryQuery
                        .browseSelection !==
                      null
                    }

                    onImport={
                      handleImport
                    }

                    onClearSearch={
                      handleClearSearch
                    }

                    onClearFilters={
                      handleClearFilters
                    }

                    onClearBrowse={() =>
                      handleBrowseChange(
                        null
                      )
                    }

                    onResetView={
                      handleResetView
                    }
                  />
                )
              }

            />

            <LibraryAlphabetIndex
              visible={
                showAlphabetIndex
              }

              availableLetters={
                availableLetters
              }

              direction={
                libraryQuery.sort
                  .direction
              }

              onSelectLetter={scrollToLetter}
            />
          </View>
        </View>
      </View>

      {showDeleteForm &&
        deletedMusicId != null && (
          <DeleteModal
            itemId={deletedMusicId}

            onCancel={() => {
              setShowDeleteForm(false);
              setDeletedMusicId(
                undefined
              );
            }}

            onDelete={
              handleConfirmDelete
            }
          />
        )}
      {exportItem && <LibraryScoreExportModal key={`${exportItem.id}:${exportItem.uri}`} item={exportItem} onClose={() => setExportItem(null)} />}
    </View>
    </ScreenGuide>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  headerSeparator: {
    height: StyleSheet.hairlineWidth,
  },

  content: {
    flex: 1,
    flexDirection: "row",
    position: "relative",
  },

  mainPanel: {
    flex: 1,
    minWidth: 0,
  },

  sidebarToggle: {
    position: "absolute",
    top: 0,
    width: 36,
    height: 36,

    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,

    borderTopWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,

    alignItems: "center",
    justifyContent: "center",

    zIndex: 20,
    elevation: 3,
  },

  listPanel: {
    flex: 1,
    position: "relative",
  },

  listContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: LIBRARY_LIST_TOP_PADDING,
  },

  scoreRow: {
    paddingBottom: LIBRARY_CARD_SPACING,
  },

  sectionHeader: {
    paddingHorizontal: 4,
    paddingTop: 12,
    paddingBottom: 6,
    justifyContent: "center",
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.5,
  },

  selectionBar: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    gap: 8,
  },

  selectionChips: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },

  selectionChip: {
    minHeight: 30,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 6,
  },

  selectionChipText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "500",
  },

  resultCount: {
    fontSize: 12,
    flexShrink: 0,
  },
});

export default LibraryScreen;
