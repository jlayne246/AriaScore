import { AppAlert } from "../utils/appAlert";
import ScreenGuide, {GuideTarget} from "../components/ScreenGuide";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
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
import { createCoalescedRefresh, retryCatalogueRead, observeCatalogueChanges } from "../utils/catalogueRefresh";
import BulkCloudUploadModal from "../components/settings/BulkCloudUploadModal";
import { getCloudOperation, subscribeCloudOperation, subscribeCloudChanges, readCachedCloudView, refreshCloud, downloadCloudScore, removeScoreDownload, deleteCloudScoreEverywhere, resolveScoreIdentityDetails, publishLocalScore, chooseScoreVersion, type CloudView } from "../src/services/cloud/drive/liveLibrary";
import { mergeCloudCatalogue, filterCloudAvailability, type CloudAvailability } from "../utils/library/cloudCatalogue";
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

  const [cloudView,setCloudView]=useState<CloudView|null>(null);
  const [loadError,setLoadError]=useState<string|null>(null);
  const hasCatalogue=useRef(getCachedCatalogue()!==null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const [cloudBusy,setCloudBusy]=useState(false);
  const [bulkSelection,setBulkSelection]=useState(false);
  const [selectedCloudIds,setSelectedCloudIds]=useState<Set<string>>(new Set());
  const [bulkOpen,setBulkOpen]=useState(false);
  const [bulkSnapshot,setBulkSnapshot]=useState<string[]>([]);
  const cloudLock=useRef(false);
  const [availability,setAvailability]=useState<CloudAvailability>("all");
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

  const loadMusic = useMemo(()=>createCoalescedRefresh(async()=>{
    let results:MusicItemWithAllData[]|undefined;
    try{
      results=await retryCatalogueRead(getMusicWithAllData);
      if(!mounted.current)return results;
      setMusicList(results);
      hasCatalogue.current=true;
      setLoadError(null);
    }catch(error){
      console.error("Failed to load music:",error);
      if(mounted.current)setLoadError(hasCatalogue.current?"Couldn't refresh your library. Showing the last loaded catalogue.":"Couldn't load your music library.");
    }finally{
      if(mounted.current)setLoading(false);
    }
    if(results&&mounted.current){
      try{
        const snapshot=await retryCatalogueRead(readCachedCloudView);
        if(mounted.current)setCloudView(snapshot);
      }catch(error){
        console.warn("Could not refresh the cached cloud catalogue",error);
        if(mounted.current)setLoadError("Couldn't refresh cloud scores. Previously loaded items are retained.");
      }
    }
    return results;
  }),[]);

  useFocusEffect(
    useCallback(() => {
      void loadMusic();
      return observeCatalogueChanges({
        getOperation:getCloudOperation,onChanges:subscribeCloudChanges,onOperation:subscribeCloudOperation,
      },()=>{void loadMusic();});
    }, [loadMusic])
  );

  const runCloud=async (action:()=>Promise<CloudView>,openId?:string)=>{
    if(cloudLock.current)return;
    cloudLock.current=true;setCloudBusy(true);
    try{
      const result=await action();
      setCloudView(result);
      const local=await loadMusic();
      if(openId&&local){const id=result.local.find(x=>x.cloudId===openId)?.id;const item=local.find(x=>x.id===id);if(item?.uri&&item.id!=null){Keyboard.dismiss();navigation.navigate("Reader",{uri:item.uri,musicId:item.id,origin:"library"});}}
    }catch(e){const message=e instanceof Error?e.message:"Cloud operation failed";AppAlert.alert("Cloud & Sync",/https?:|Bearer |access_token|upload_id/i.test(message)?"Cloud operation failed. Check connectivity and authorization.":message);}
    finally{cloudLock.current=false;setCloudBusy(false);}
  };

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

  const unifiedMusic=useMemo(()=>mergeCloudCatalogue(musicList,cloudView),[musicList,cloudView]);
  const visibleMusic=useMemo(()=>filterCloudAvailability(unifiedMusic,cloudView?availability:"all"),[unifiedMusic,cloudView,availability]);

  const collectionMusic = useMemo(
    () =>
      filterByCollection(
        visibleMusic,
        libraryQuery.collection
      ),
    [
      visibleMusic,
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
        visibleMusic
      ),
    [visibleMusic]
  );

  const {
    items: filteredMusic,
    sections,
    availableLetters,
  } = useMemo(
    () =>
      processLibraryMusic(
        visibleMusic,
        libraryQuery
      ),
    [visibleMusic, libraryQuery]
  );

  const selectable=useMemo(()=>filteredMusic.flatMap(item=>item.id!=null&&!!item.uri&&item.cloud?[item.cloud.cloudId]:[]),[filteredMusic]);
  useEffect(()=>{if(!cloudView){setBulkSelection(false);setSelectedCloudIds(new Set());}},[cloudView]);
  const toggleSelected=(id:string)=>setSelectedCloudIds(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next;});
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

      AppAlert.alert(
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
    if(!item.uri&&item.cloud?.remote){
      const r=item.cloud.remote;
      if(r.status!=="cloud-only"||!r.revisionId){AppAlert.alert("Cloud score","Resolve the cloud version before downloading.");return;}
      void runCloud(()=>downloadCloudScore(r.id,r.revisionId),r.id);return;
    }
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

      AppAlert.alert(
        "Delete Score",
        error instanceof Error ? error.message : "Unable to delete the selected score."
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

        AppAlert.alert(
          "Delete Score",
          error instanceof Error ? error.message : "Unable to delete the selected score."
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

        AppAlert.alert(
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

  const renderMusicItem = (item:MusicItemWithAllData) => {
    const cloud=item.cloud,r=cloud?.remote,cloudOnly=!item.uri&&!!cloud;
    type Action={label:string;icon:keyof typeof Ionicons.glyphMap;onPress:()=>void;disabled?:boolean;destructive?:boolean};
    const actions:Action[]=[];
    const add=(label:string,icon:Action["icon"],action:()=>Promise<CloudView>,confirm?:string)=>{
      actions.push({label,icon,disabled:cloudBusy,onPress:()=>confirm?AppAlert.alert(label,confirm,[{text:"Cancel",style:"cancel"},{text:"Continue",onPress:()=>{void runCloud(action);}}]):void runCloud(action)});
    };
    if(cloud&&item.id!=null&&!r){
      const id=item.id;
      add("Sync score to cloud","cloud-upload-outline",()=>publishLocalScore(id,cloud.cloudId),"Upload this score and its metadata to your Google Drive?");
    }
    if(r?.status==="cloud-only")add("Download to library","cloud-download-outline",()=>downloadCloudScore(r.id,r.revisionId));
    if(r?.status==="on-device"&&item.uri)add("Remove Download","cloud-offline-outline",()=>removeScoreDownload(r.id,r.revisionId),"Remove only the downloaded PDF? Your score, annotations, bookmarks and setlists will remain. Download it again whenever needed.");
    if(r?.revisionId&&["on-device","cloud-only","update-available","conflict"].includes(r.status)){
      actions.push({label:"Delete Everywhere",icon:"trash-outline",destructive:true,disabled:cloudBusy,onPress:()=>AppAlert.alert("Delete Everywhere",
        "Remove this score, its annotations, bookmarks and setlist entries from your cloud library and all synchronised devices? The deletion is queued until sync. Local unsynced edits may be lost; revision history is retained.",
        [{text:"Cancel",style:"cancel"},{text:"Delete Everywhere",style:"destructive",onPress:()=>{void runCloud(()=>deleteCloudScoreEverywhere(r.id,r.revisionId));}}])});
    }
    if(r?.status==="update-available"&&r.needsIdentityReview){
      add("Keep local details","cloud-upload-outline",()=>resolveScoreIdentityDetails(r.id,r.revisionId,"local"),"These PDFs are identical but their metadata differs. Publish the local title, details and favourite state? The previous cloud revision is retained.");
      add("Use cloud details","cloud-download-outline",()=>resolveScoreIdentityDetails(r.id,r.revisionId,"cloud"),"Replace local score metadata with the cloud version? The PDF, annotations, labels, bookmarks and setlist entries remain.");
    }else if(r?.status==="update-available")add("Retrieve score update","cloud-download-outline",()=>downloadCloudScore(r.id,r.revisionId),"Apply the cloud metadata update if local data is unchanged?");
    if(r?.status==="conflict")for(const choice of r.choices??[])add("Choose "+choice.label,"git-merge-outline",()=>chooseScoreVersion(r.id,choice.revisionId,r.headIds??[]),"Select this version? Prior versions remain in history.");
    const statusMap:{[key:string]:{label:string;icon:keyof typeof Ionicons.glyphMap}}={
      "local-only":{label:"Local only",icon:"phone-portrait-outline"},
      "cloud-copy":{label:"On device · On cloud",icon:"cloud-done-outline"},
      "cloud-only":{label:"Cloud only",icon:"cloud-download-outline"},
      "update-available":{label:"Cloud update available",icon:"sync-outline"},
      "conflict":{label:"Cloud conflict",icon:"alert-circle-outline"},
      "unavailable":{label:"Cloud unavailable",icon:"cloud-offline-outline"},
    };
    return <MusicItemCard item={item} libraryHeight={layout.cardHeight}
      onCompleteMetadata={!item.metadata&&!bulkSelection&&((item.id!=null&&item.uri)||(r?.status==="cloud-only"&&r.revisionId))?()=>{
        if(item.id!=null&&item.uri){navigation.navigate("Metadata",{mode:"edit",musicId:item.id,pdfUri:item.uri});return;}
        if(r)void runCloud(async()=>{const result=await downloadCloudScore(r.id,r.revisionId);const id=result.local.find(x=>x.cloudId===r.id)?.id;const local=await getMusicWithAllData();const score=local.find(x=>x.id===id);if(score?.id!=null&&score.uri)navigation.navigate("Metadata",{mode:"edit",musicId:score.id,pdfUri:score.uri});return result;});
      }:undefined}
      cloudOnly={cloudOnly} cloudStatus={r?.needsIdentityReview?{label:"Review score details",icon:"alert-circle-outline"}:cloud?statusMap[cloud.state]:undefined} cloudActions={actions}
      selectionMode={bulkSelection} selected={!!cloud&&selectedCloudIds.has(cloud.cloudId)} onToggleSelection={cloud&&item.id!=null&&!!item.uri?()=>toggleSelected(cloud.cloudId):undefined}
      onOpen={()=>openPDF(item)}
      onDelete={()=>{if(item.id!=null)handleDelete(item.id);}}
      hideDelete={!!r}
      onShare={cloudOnly?undefined:()=>setExportItem(item)}
      onToggleFavourite={item.id!=null?()=>handleToggleFavourite(item.id):undefined}
      favouriteBusy={item.id!=null&&busyFavouriteIds.includes(item.id)}/>;
  };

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

      {cloudView&&<View style={{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingVertical:6,gap:6}}>
        <View style={{flex:1,flexDirection:"row",flexWrap:"wrap",gap:6}}>
          {([{id:"all",label:"All locations"},{id:"on-device",label:"On device"},{id:"cloud-only",label:"Cloud only"}] as const).map(option=>
            <TouchableOpacity key={option.id} onPress={()=>setAvailability(option.id)} accessibilityRole="button" accessibilityState={{selected:availability===option.id}} style={{paddingVertical:7,paddingHorizontal:10,borderRadius:8,backgroundColor:availability===option.id?colors.selectedBackground:colors.surfaceSecondary}}>
              <Text style={{color:availability===option.id?colors.accent:colors.secondaryText,fontSize:13}}>{option.label}</Text>
            </TouchableOpacity>)}
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={bulkSelection?"Exit selection":"Select scores for upload"} disabled={cloudBusy} onPress={()=>{setBulkSelection(v=>!v);setSelectedCloudIds(new Set());}} style={{padding:8}}>
          <Ionicons name={bulkSelection?"close-outline":"checkbox-outline"} size={22} color={colors.accent}/>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh cloud library" disabled={cloudBusy} onPress={()=>{void runCloud(()=>refreshCloud());}} style={{padding:8}}>
          {cloudBusy?<ActivityIndicator color={colors.accent}/>:<Ionicons name="sync-outline" size={22} color={colors.accent}/>}
        </TouchableOpacity>
      </View>}
      {cloudView&&bulkSelection&&<View style={{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingVertical:8,gap:10,backgroundColor:colors.surfaceSecondary}}>
        <Text style={{flex:1,color:colors.text,fontWeight:"600"}}>{selectedCloudIds.size} selected</Text>
        <TouchableOpacity accessibilityRole="button" onPress={()=>setSelectedCloudIds(prev=>{const all=selectable.length>0&&selectable.every(id=>prev.has(id));const next=new Set(prev);for(const id of selectable)all?next.delete(id):next.add(id);return next;})}><Text style={{color:colors.accent,padding:6}}>{selectable.length>0&&selectable.every(id=>selectedCloudIds.has(id))?"Deselect visible":"Select visible"}</Text></TouchableOpacity>
        <TouchableOpacity disabled={!selectedCloudIds.size||cloudBusy} accessibilityRole="button" onPress={()=>{setBulkSnapshot([...selectedCloudIds]);setBulkOpen(true);}} style={{backgroundColor:colors.accent,borderRadius:8,padding:9,opacity:!selectedCloudIds.size||cloudBusy?0.5:1}}><Text style={{color:"white",fontWeight:"600"}}>Sync selected</Text></TouchableOpacity>
      </View>}
      <BulkCloudUploadModal visible={bulkOpen} selected={bulkSnapshot} onClose={()=>{setBulkOpen(false);setBulkSelection(false);setSelectedCloudIds(new Set());}} onFinished={()=>{void loadMusic();}}/>
      {loadError&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry library refresh" onPress={()=>{void loadMusic();}} style={{flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:16,paddingVertical:10,backgroundColor:colors.surfaceSecondary}}><Text accessibilityLiveRegion="polite" style={{flex:1,color:colors.secondaryText}}>{loadError}</Text><Text style={{color:colors.accent,fontWeight:"600"}}>Retry</Text></TouchableOpacity>}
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
              extraData={{busyFavouriteIds,cloudBusy,bulkSelection,selectedCloudIds}}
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
                loading || (loadError&&!hasCatalogue.current) ? undefined : (
                  <LibraryEmptyState
                    collection={
                      libraryQuery
                        .collection
                    }

                    totalScores={
                      unifiedMusic.length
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
