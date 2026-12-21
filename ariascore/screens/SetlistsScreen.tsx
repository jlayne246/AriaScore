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
  View,
  Text,
  FlatList,
  BackHandler,
  Keyboard,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
} from "react-native";

import {
  useFocusEffect,
  useNavigation,
} from "@react-navigation/native";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { useAppTheme } from "../utils/theme/useAppTheme";

import {
  createSetlist,
  updateSetlist,
  deleteSetlist,
  getSetlistSummaries,
} from "../utils/database";

import {
  getSetlistFolders,
  createSetlistFolder,
  renameSetlistFolder,
  moveSetlistFolder,
  deleteSetlistFolder,
} from "../utils/setlists/folders";

import {
  getAllSetlistFolderMemberships,
  updateSetlistFolderMemberships,
  removeSetlistFromFolder,
} from "../utils/setlists/memberships";

import {
  duplicateSetlist,
  getDuplicateSetlistName,
} from "../utils/setlists/duplication";

import {
  getVisibleFolders,
  getVisibleSetlists,
  getFolderBreadcrumbs,
  getParentLocation,
} from "../utils/setlists/navigation";

import {
  sortSetlists,
  sortSetlistFolders,
} from "../utils/setlists/sorting";

import type {
  SetlistLocation,
  SetlistSortMode,
  SetlistWithFolders,
  SetlistFolderSummary,
} from "../utils/setlists/types";

import SetlistsHeader from "../components/setlists/SetlistsHeader";
import SetlistsAddMenu from "../components/setlists/SetlistsAddMenu";
import SetlistsSortMenu from "../components/setlists/SetlistsSortMenu";
import SetlistsBreadcrumb from "../components/setlists/SetlistsBreadcrumb";
import SetlistsSearchBar from "../components/setlists/SetlistsSearchBar";

import SetlistFolderCard from "../components/setlists/SetlistFolderCard";
import SetlistCard from "../components/setlists/SetlistCard";
import CloudSetlistCard from "../components/setlists/CloudSetlistCard";
import {Ionicons} from "@expo/vector-icons";
import {subscribeCloudChanges,readCachedCloudView,refreshCloud,publishSetlist,downloadSetlist,type CloudView,type CloudSetlist} from "../src/services/cloud/drive/liveLibrary";
import {buildCloudBrowser,visibleCloudSetlists,sortUnifiedSetlists,type CloudSetlistRow,type CloudFolder} from "../utils/setlists/cloudBrowser";
import AllSetlistsCard from "../components/setlists/AllSetlistsCard";
import SetlistsEmptyState from "../components/setlists/SetlistsEmptyState";

import SetlistInsertModal from "../components/setlists/SetlistInsertModal";
import SetlistFormModal from "../components/setlists/SetlistFormModal";
import SetlistFolderModal from "../components/setlists/SetlistFolderModal";
import SetlistMoveModal from "../components/setlists/SetlistMoveModal";
import SetlistFolderMembershipModal from "../components/setlists/SetlistFolderMembershipModal";
import SetlistDuplicateModal from "../components/setlists/SetlistDuplicateModal";

import DeleteModal from "../components/DeleteModal";

import SetlistsSelectionBar, {
  SetlistsSelectionHeader,
  type SetlistBulkAction,
} from "../components/setlists/SetlistsSelectionBar";

import SetlistBulkActionModal, {
  type BulkActionOptions,
} from "../components/setlists/SetlistBulkActionModal";

import {
  bulkUpdateMemberships,
  bulkDuplicateSetlists,
  bulkDeleteSetlists,
} from "../utils/setlists/bulk";

type DialogState =
  | { type: "none" }
  | { type: "insert-setlists"; folderId: number }
  | {
      type: "create-setlist";
      folderId: number | null;
    }
  | {
      type: "edit-setlist";
      setlist: SetlistWithFolders;
    }
  | {
      type: "create-folder";
      parentId: number | null;
    }
  | {
      type: "rename-folder";
      folder: SetlistFolderSummary;
    }
  | {
      type: "move-folder";
      folder: SetlistFolderSummary;
    }
  | {
      type: "organise-setlist";
      setlist: SetlistWithFolders;
    }
  | {
      type: "duplicate-setlist";
      setlist: SetlistWithFolders;
      suggestedName: string;
    }
  | {
      type: "delete-setlist";
      setlist: SetlistWithFolders;
    }
  | {
      type: "delete-folder";
      folder: SetlistFolderSummary;
    }
  | {
      type: "remove-membership";
      setlist: SetlistWithFolders;
      folderId: number;
    };

type BrowserRow =
  | {
      type: "all";
      key: string;
    }
  | {
      type: "heading";
      key: string;
      title: string;
    }
  | {
      type: "folder";
      key: string;
      folder: CloudFolder;
    }
  | {type:"cloud-setlist";key:string;item:CloudSetlistRow}
  | {
      type: "setlist";
      key: string;
      setlist: SetlistWithFolders;
    };

export default function SetlistsScreen() {
  const { colors } = useAppTheme();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const listRef = useRef<FlatList<BrowserRow>>(null);

  const [setlists, setSetlists] =
    useState<SetlistWithFolders[]>([]);

  const [folders, setFolders] =
    useState<SetlistFolderSummary[]>([]);

  const [cloudView,setCloudView]=useState<CloudView|null>(null);
  const [cloudBusy,setCloudBusy]=useState(false);
  const cloudLock=useRef(false);
  const virtualIds=useRef(new Map<string,number>());
  const [loading, setLoading] = useState(false);
  const [initialised, setInitialised] = useState(false);

  const [loadError, setLoadError] =
    useState<string | null>(null);

  const [location, setLocation] =
    useState<SetlistLocation>({
      type: "root",
    });

  const [sortMode, setSortMode] =
    useState<SetlistSortMode>("name");

  const [searchOpen, setSearchOpen] =
    useState(false);

  const [search, setSearch] =
    useState("");

  const [dialog, setDialog] =
    useState<DialogState>({
      type: "none",
    });

  const [selectionMode, setSelectionMode] =
    useState(false);

  const [selectedIds, setSelectedIds] =
    useState<Set<number>>(
      () => new Set()
    );

  const [bulkAction, setBulkAction] =
    useState<SetlistBulkAction | null>(null);

  const loadingRef = useRef<Promise<void> | null>(null);
  const deletingRef = useRef(false);
  const duplicateLoadingRef = useRef(false);

  useEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  // ----------------------------------
  // Load the catalogue in bulk.
  // ----------------------------------

  const loadCollections = useCallback(
    async (): Promise<void> => {
      if (loadingRef.current) {
        return loadingRef.current;
      }

      const request = (async () => {
        setLoading(true);
        setLoadError(null);

        try {
          // Sequential database reads.
          const summaries =
            await getSetlistSummaries();

          const folderResults =
            await getSetlistFolders();

          const memberships =
            await getAllSetlistFolderMemberships();

          const membershipMap =
            new Map<number, number[]>();

          for (const membership of memberships) {
            const ids =
              membershipMap.get(
                membership.setlist_id
              ) ?? [];

            ids.push(membership.folder_id);

            membershipMap.set(
              membership.setlist_id,
              ids
            );
          }

          const organisedSetlists:
            SetlistWithFolders[] =
              summaries.map(setlist => ({
                ...setlist,

                folder_ids:
                  membershipMap.get(
                    setlist.id
                  ) ?? [],
              }));

          setSetlists(organisedSetlists);
          setFolders(folderResults);
          try{setCloudView(await readCachedCloudView());}catch{setCloudView(null);}

          // Recover if the current folder
          // no longer exists.
          setLocation(previous => {
            if (
              previous.type === "folder" && previous.folderId>0 &&
              !folderResults.some(
                folder =>
                  folder.id === previous.folderId
              )
            ) {
              return { type: "root" };
            }

            return previous;
          });
        } catch (error) {
          console.error(
            "Failed to load setlists:",
            error
          );

          setLoadError(
            "Could not load your setlists."
          );
        } finally {
          setLoading(false);
          setInitialised(true);
        }
      })();

      loadingRef.current = request;

      try {
        await request;
      } finally {
        loadingRef.current = null;
      }
    },
    []
  );

  // Used after a successful mutation.
  // Wait for any previous load, then
  // retrieve the latest database state.
  const refreshCollections = useCallback(
    async () => {
      if (loadingRef.current) {
        await loadingRef.current;
      }

      await loadCollections();
    },
    [loadCollections]
  );

  useFocusEffect(
    useCallback(() => {
      void loadCollections();
      return subscribeCloudChanges(()=>{void loadCollections();});
    }, [loadCollections])
  );

  // ----------------------------------
  // Current browser location.
  // ----------------------------------

  const currentFolderId =
    location.type === "folder"
      ? location.folderId
      : null;

  const cloudBrowser=useMemo(()=>buildCloudBrowser(folders,setlists,cloudView,id=>{const existing=virtualIds.current.get(id);if(existing!==undefined)return existing;const next=-virtualIds.current.size-1;virtualIds.current.set(id,next);return next;}),[folders,setlists,cloudView]);
  const browseFolders=cloudBrowser.folders;
  const virtualFolder=currentFolderId!==null&&currentFolderId<0;
  useEffect(()=>{if(virtualFolder&&!browseFolders.some(f=>f.id===currentFolderId))setLocation({type:"root"});},[virtualFolder,browseFolders,currentFolderId]);
  const folderMap = useMemo(
    () =>
      new Map(
        browseFolders.map(folder => [
          folder.id,
          folder,
        ])
      ),
    [browseFolders]
  );

  const currentFolder =
    currentFolderId !== null
      ? folderMap.get(currentFolderId)
      : undefined;

  const title =
    location.type === "all"
      ? "All Setlists"
      : currentFolder?.name ?? "Setlists";

  const breadcrumbs = useMemo(
    () =>
      currentFolderId !== null
        ? getFolderBreadcrumbs(
            currentFolderId,
            browseFolders
          )
        : [],
    [currentFolderId, browseFolders]
  );

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setBulkAction(null);
  }, []);

  const enterSelectionMode = useCallback(
    (setlistId: number) => {
      Keyboard.dismiss();

      setSelectionMode(true);
      setSelectedIds(
        new Set([setlistId])
      );
    },
    []
  );

  const toggleSetlistSelection = useCallback(
    (setlistId: number) => {
      setSelectedIds(previous => {
        const next = new Set(previous);

        if (next.has(setlistId)) {
          next.delete(setlistId);
        } else {
          next.add(setlistId);
        }

        return next;
      });
    },
    []
  );

  const navigateToLocation = useCallback(
    (destination: SetlistLocation) => {
      Keyboard.dismiss();

      setSearch("");
      setSearchOpen(false);
      setLocation(destination);
    },
    []
  );

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearch("");
    setSearchOpen(false);
  }, []);

  const handleBack = useCallback(() => {
    if (selectionMode) {
      exitSelectionMode();
      return;
    }

    if (searchOpen) {
      closeSearch();
      return;
    }

    const parent = getParentLocation(
      location,
      browseFolders
    );

    if (parent !== null) {
      navigateToLocation(parent);
      return;
    }

    navigation.goBack();
  }, [
    searchOpen,
    closeSearch,
    location,
    browseFolders,
    navigateToLocation,
    navigation,
  ]);

  useFocusEffect(
    useCallback(() => {
      const subscription =
        BackHandler.addEventListener(
          "hardwareBackPress",
          () => {
            if (
              selectionMode ||
              searchOpen ||
              location.type !== "root"
            ) {
              handleBack();
              return true;
            }

            return false;
          }
        );

      return () => subscription.remove();
    }, [
      searchOpen,
      location,
      handleBack,
    ])
  );

  useEffect(() => {
    listRef.current?.scrollToOffset({
      offset: 0,
      animated: false,
    });
  }, [location]);

  // ----------------------------------
  // Search and sort.
  // ----------------------------------

  const query = search.trim().toLowerCase();
  const searching = query.length > 0;

  const visibleFolders = useMemo(() => {
    const results = searching
      ? browseFolders.filter(folder =>
          folder.name.toLowerCase().includes(query)
        )
      : getVisibleFolders(
          browseFolders,
          location
        );

    return sortSetlistFolders(results);
  }, [
    browseFolders,
    searching,
    query,
    location,
  ]);

  const visibleSetlists = useMemo(() => {
    const results = searching
      ? setlists.filter(setlist =>
          setlist.name
            .toLowerCase()
            .includes(query) ||
          (setlist.description ?? "")
            .toLowerCase()
            .includes(query)
        )
      : getVisibleSetlists(
          setlists,
          location
        );

    return sortSetlists(
      results,
      sortMode
    );
  }, [
    setlists,
    searching,
    query,
    location,
    sortMode,
  ]);

  const visibleRemote=useMemo(()=>visibleCloudSetlists(cloudBrowser.remoteOnly,location,query),[cloudBrowser,location,query]);
  const unifiedSetlists=useMemo(()=>sortUnifiedSetlists(visibleSetlists,visibleRemote,sortMode),[visibleSetlists,visibleRemote,sortMode]);
  const selectedSetlists = useMemo(
    () =>
      visibleSetlists.filter(
        setlist => selectedIds.has(setlist.id)
      ),
    [visibleSetlists, selectedIds]
  );

  const selectedCount =
    selectedSetlists.length;

  const allowBulkMove =
    !searching &&
    location.type !== "all";

  const allowBulkRemove =
    !searching &&
    currentFolderId !== null;

  const toggleSelectAll = () => {
    const visibleIds =
      visibleSetlists.map(
        setlist => setlist.id
      );

    const allSelected =
      visibleIds.length > 0 &&
      visibleIds.every(
        id => selectedIds.has(id)
      );

    setSelectedIds(
      allSelected
        ? new Set()
        : new Set(visibleIds)
    );
  };

  useEffect(() => {
    const visibleIds = new Set(
      visibleSetlists.map(item => item.id)
    );

    setSelectedIds(previous => {
      const next = new Set(
        [...previous].filter(
          id => visibleIds.has(id)
        )
      );

      return next.size === previous.size
        ? previous
        : next;
    });
  }, [visibleSetlists]);

  const getFolderPath = useCallback(
    (folderId: number) => {
      return getFolderBreadcrumbs(
        folderId,
        browseFolders
      )
        .map(folder => folder.name)
        .join(" / ");
    },
    [browseFolders]
  );

  const getSetlistFolderSubtitle = useCallback(
    (setlist: SetlistWithFolders) => {
      if (setlist.folder_ids.length === 0) {
        return "Setlists (Root)";
      }

      return setlist.folder_ids
        .map(getFolderPath)
        .filter(Boolean)
        .join(" · ");
    },
    [getFolderPath]
  );

  const handleBulkAction = async (
    options: BulkActionOptions
  ) => {
    if (!bulkAction) return;

    const ids = selectedSetlists.map(
      setlist => setlist.id
    );

    if (ids.length === 0) return;

    switch (bulkAction) {
      case "add":
        await bulkUpdateMemberships(ids, {
          operation: "add",
          destinationFolderId:
            options.destinationFolderId,
        });
        break;

      case "move":
        if (!allowBulkMove) {
          throw new Error(
            "Move is unavailable in this view."
          );
        }

        await bulkUpdateMemberships(ids, {
          operation: "move",

          sourceFolderId: currentFolderId,

          destinationFolderId:
            options.destinationFolderId,
        });
        break;

      case "remove":
        if (!allowBulkRemove) {
          throw new Error(
            "No source folder selected."
          );
        }

        await bulkUpdateMemberships(ids, {
          operation: "remove",
          sourceFolderId: currentFolderId,
        });
        break;

      case "duplicate":
        await bulkDuplicateSetlists(ids, {
          copyReaderSettings:
            options.copyReaderSettings,

          copyFolderMemberships:
            options.copyFolderMemberships,
        });
        break;

      case "delete":
        await bulkDeleteSetlists(ids);
        break;
    }

    await refreshCollections();

    exitSelectionMode();
  };

  // ----------------------------------
  // Construct the virtualised list.
  // ----------------------------------

  const rows = useMemo<BrowserRow[]>(() => {
    const result: BrowserRow[] = [];

    if (selectionMode) {
      return visibleSetlists.map(setlist => ({
        type: "setlist",
        key: `setlist-${setlist.id}`,
        setlist,
      }));
    }

    if (
      !searching &&
      location.type === "root" &&
      setlists.length+cloudBrowser.remoteOnly.length > 0
    ) {
      result.push({
        type: "all",
        key: "all-setlists",
      });
    }

    if (visibleFolders.length > 0) {
      result.push({
        type: "heading",
        key: "folders-heading",
        title: "Folders",
      });

      for (const folder of visibleFolders) {
        result.push({
          type: "folder",
          key: `folder-${folder.id}`,
          folder,
        });
      }
    }

    if (unifiedSetlists.length > 0) {
      result.push({
        type: "heading",
        key: "setlists-heading",
        title: "Setlists",
      });

      for(const row of unifiedSetlists){
        if(row.kind==="local")result.push({type:"setlist",key:`setlist-${row.item.id}`,setlist:row.item});
        else result.push({type:"cloud-setlist",key:`cloud-setlist-${row.item.remote.id}`,item:row.item});
      }
    }

    return result;
  }, [
    searching,
    location,
    setlists.length,
    visibleFolders,
    visibleSetlists, unifiedSetlists, cloudBrowser.remoteOnly.length, selectionMode,
  ]);

  // ----------------------------------
  // Dialog management.
  // ----------------------------------

  const closeDialog = useCallback(() => {
    setDialog({ type: "none" });
  }, []);

  const openCreateSetlist = () => {
    if(virtualFolder)return;
    Keyboard.dismiss();

    setDialog({
      type: "create-setlist",
      folderId: currentFolderId,
    });
  };

  const openInsertSetlists = () => {
    if (currentFolderId === null || virtualFolder) return;
    Keyboard.dismiss();
    setDialog({ type: "insert-setlists", folderId: currentFolderId });
  };

  const openCreateFolder = () => {
    if(virtualFolder)return;
    Keyboard.dismiss();

    setDialog({
      type: "create-folder",
      parentId: currentFolderId,
    });
  };

  const openSetlist = (
    setlist: SetlistWithFolders
  ) => {
    Keyboard.dismiss();

    navigation.navigate(
      "SetlistDetail",
      {
        setlistId: setlist.id,
      }
    );
  };

  const openDuplicateDialog = async (
    setlist: SetlistWithFolders
  ) => {
    if (duplicateLoadingRef.current) return;

    duplicateLoadingRef.current = true;

    try {
      const suggestedName =
        await getDuplicateSetlistName(
          setlist.id
        );

      setDialog({
        type: "duplicate-setlist",
        setlist,
        suggestedName,
      });
    } catch (error) {
      console.error(
        "Could not prepare duplicate:",
        error
      );

      AppAlert.alert(
        "Could not duplicate setlist",
        "Please try again."
      );
    } finally {
      duplicateLoadingRef.current = false;
    }
  };

  // ----------------------------------
  // Destructive operations.
  // ----------------------------------

  const handleDestructiveAction = async (
    operation: () => Promise<void>,
    errorTitle: string
  ) => {
    if (deletingRef.current) return;

    deletingRef.current = true;

    closeDialog();

    try {
      await operation();
      await refreshCollections();
    } catch (error) {
      console.error(errorTitle, error);

      AppAlert.alert(
        errorTitle,
        error instanceof Error
          ? error.message
          : "Please try again."
      );
    } finally {
      deletingRef.current = false;
    }
  };

  // ----------------------------------
  // Render browser rows.
  // ----------------------------------

  const runCloud=async(action:()=>Promise<CloudView>,openId?:string)=>{
    if(cloudLock.current)return;
    cloudLock.current=true;setCloudBusy(true);
    try{
      const result=await action();setCloudView(result);await refreshCollections();
      if(openId){const row=result.localSetlists.find(x=>x.cloudId===openId);if(row){Keyboard.dismiss();navigation.navigate("SetlistDetail",{setlistId:row.id});}}
    }catch(e){const message=e instanceof Error?e.message:"Cloud operation failed";AppAlert.alert("Cloud & Sync",/https?:|Bearer |access_token|upload_id/i.test(message)?"Cloud operation failed. Check connectivity and authorization.":message);await refreshCollections();}
    finally{cloudLock.current=false;setCloudBusy(false);}
  };
  const retrieveCloudSetlist=(remote:CloudSetlist,open=false)=>{
    AppAlert.alert(open?"Download & open?":"Download setlist?",remote.name+" and its missing scores will be downloaded. Existing local scores are not overwritten.",[{text:"Cancel",style:"cancel"},{text:"Download",onPress:()=>{void runCloud(()=>downloadSetlist(remote.id,remote.revisionId),open?remote.id:undefined);}}]);
  };
  const renderRow = ({
    item,
  }: {
    item: BrowserRow;
  }) => {
    switch (item.type) {
      case "all":
        return (
          <AllSetlistsCard
            count={setlists.length+cloudBrowser.remoteOnly.length}
            onPress={() =>
              navigateToLocation({
                type: "all",
              })
            }
          />
        );

      case "heading":
        return (
          <Text
            style={[
              styles.sectionHeading,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {item.title}
          </Text>
        );

      case "folder": {
        const folder = item.folder;

        return (
          <SetlistFolderCard
            folder={folder}
            cloudOnly={folder.cloudOnly}
            subtitle={
              searching
                ? folder.parent_id === null
                  ? "Setlists (Root)"
                  : getFolderPath(
                      folder.parent_id
                    )
                : undefined
            }
            onOpen={() =>
              navigateToLocation({
                type: "folder",
                folderId: folder.id,
              })
            }
            onRename={() =>
              setDialog({
                type: "rename-folder",
                folder,
              })
            }
            onMove={() =>
              setDialog({
                type: "move-folder",
                folder,
              })
            }
            onDelete={() =>
              setDialog({
                type: "delete-folder",
                folder,
              })
            }
          />
        );
      }

      case "cloud-setlist":
        return <CloudSetlistCard item={item.item.remote} busy={cloudBusy} subtitle={searching?item.item.folderIds.map(getFolderPath).join(" · "):undefined} onDownload={()=>retrieveCloudSetlist(item.item.remote)} onOpen={()=>retrieveCloudSetlist(item.item.remote,true)}/>;
      case "setlist": {
        const setlist = item.setlist;
        const remote=cloudBrowser.matched.get(setlist.id);
        const local=cloudView?.localSetlists.find(s=>s.id===setlist.id);

        const canRemoveMembership =
          !searching &&
          currentFolderId !== null &&
          setlist.folder_ids.includes(
            currentFolderId
          );

        return (
          <SetlistCard
            item={setlist}
            cloudStatus={local?(remote?.status==="conflict"?"Cloud conflict":remote?.status==="update-available"?"Cloud update available":remote?"On device · On cloud":"Local only"):undefined}
            cloudActions={local&&(!remote||remote.status==="on-device")?[{id:"publish-cloud",label:remote?"Publish setlist changes":"Sync setlist to cloud",icon:"cloud-upload-outline",disabled:cloudBusy,afterClose:true,onPress:()=>AppAlert.alert("Publish setlist?",setlist.name+" and any missing referenced scores will be uploaded to Google Drive. Previously uploaded scores are not replaced.",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>{void runCloud(()=>publishSetlist(setlist.id,local.cloudId));}}])}]:undefined}
            subtitle={
              searching
                ? getSetlistFolderSubtitle(
                    setlist
                  )
                : undefined
            }
            onOpen={() =>
              openSetlist(setlist)
            }
            onEdit={() =>
              setDialog({
                type: "edit-setlist",
                setlist,
              })
            }
            onSettings={() =>
              navigation.navigate(
                "SetlistSettings",
                {
                  setlistId: setlist.id,
                }
              )
            }
            onOrganise={() =>
              setDialog({
                type: "organise-setlist",
                setlist,
              })
            }
            onDuplicate={() =>
              void openDuplicateDialog(setlist)
            }
            onDelete={() =>
              setDialog({
                type: "delete-setlist",
                setlist,
              })
            }
            onRemoveFromFolder={
              canRemoveMembership &&
              currentFolderId !== null
                ? () =>
                    setDialog({
                      type: "remove-membership",
                      setlist,
                      folderId: currentFolderId,
                    })
                : undefined
            }

            selectionMode={selectionMode}

            selected={selectedIds.has(setlist.id)}

            onLongPress={() =>
              enterSelectionMode(setlist.id)
            }

            onToggleSelection={() =>
              toggleSetlistSelection(setlist.id)
            }
          />
        );
      }
    }
  };

  // ----------------------------------
  // Render the active management dialog.
  // ----------------------------------

  const renderDialog = () => {
    switch (dialog.type) {
      case "none":
        return null;

      case "insert-setlists":
        return (
          <SetlistInsertModal
            folderId={dialog.folderId}
            folderName={folderMap.get(dialog.folderId)?.name ?? "Folder"}
            setlists={setlists}
            onCancel={closeDialog}
            onSave={async ids => {
              await bulkUpdateMemberships(ids, {
                operation: "add",
                destinationFolderId: dialog.folderId,
              });
              await refreshCollections();
            }}
          />
        );

      case "create-setlist":
        return (
          <SetlistFormModal
            mode="create"
            folderName={
              dialog.folderId !== null
                ? folderMap.get(
                    dialog.folderId
                  )?.name
                : undefined
            }
            onCancel={closeDialog}
            onSave={async (name, description) => {
              const newId = await createSetlist(
                name,
                description,
                dialog.folderId
              );

              await refreshCollections();
              closeDialog();
              navigation.navigate("SetlistDetail", {setlistId:newId});
            }}
          />
        );

      case "edit-setlist":
        return (
          <SetlistFormModal
            mode="edit"
            initialName={dialog.setlist.name}
            initialDescription={
              dialog.setlist.description
            }
            onCancel={closeDialog}
            onSave={async (name, description) => {
              await updateSetlist(
                dialog.setlist.id,
                name,
                description
              );

              await refreshCollections();
            }}
          />
        );

      case "create-folder":
        return (
          <SetlistFolderModal
            mode="create"
            parentName={
              dialog.parentId !== null
                ? folderMap.get(
                    dialog.parentId
                  )?.name
                : undefined
            }
            onCancel={closeDialog}
            onSave={async name => {
              await createSetlistFolder(
                name,
                dialog.parentId
              );

              await refreshCollections();
            }}
          />
        );

      case "rename-folder":
        return (
          <SetlistFolderModal
            mode="rename"
            initialName={dialog.folder.name}
            onCancel={closeDialog}
            onSave={async name => {
              await renameSetlistFolder(
                dialog.folder.id,
                name
              );

              await refreshCollections();
            }}
          />
        );

      case "move-folder":
        return (
          <SetlistMoveModal
            folder={dialog.folder}
            folders={folders}
            onCancel={closeDialog}
            onMove={async parentId => {
              await moveSetlistFolder(
                dialog.folder.id,
                parentId
              );

              await refreshCollections();
            }}
          />
        );

      case "organise-setlist":
        return (
          <SetlistFolderMembershipModal
            setlist={dialog.setlist}
            folders={folders}
            onCancel={closeDialog}
            onSave={async folderIds => {
              await updateSetlistFolderMemberships(
                dialog.setlist.id,
                folderIds
              );

              await refreshCollections();
            }}
          />
        );

      case "duplicate-setlist":
        return (
          <SetlistDuplicateModal
            setlist={dialog.setlist}
            suggestedName={dialog.suggestedName}
            onCancel={closeDialog}
            onDuplicate={async options => {
              await duplicateSetlist(
                dialog.setlist.id,
                options
              );

              await refreshCollections();
            }}
          />
        );

      case "delete-setlist":
        return (
          <DeleteModal
            itemId={dialog.setlist.id}
            title={
              `Delete "${dialog.setlist.name}"?`
            }
            message={
              "This removes the setlist from all folders. If synced, the deletion is sent to other devices. The scores in your library are not deleted."
            }
            confirmLabel="Delete"
            onCancel={closeDialog}
            onDelete={id =>
              void handleDestructiveAction(
                () => deleteSetlist(id),
                "Could not delete setlist"
              )
            }
          />
        );

      case "delete-folder":
        return (
          <DeleteModal
            itemId={dialog.folder.id}
            title={
              `Delete "${dialog.folder.name}"?`
            }
            message={
              "Setlists will be preserved. Folder " +
              "memberships will be removed, and " +
              "subfolders will move to the parent folder."
            }
            confirmLabel="Delete"
            onCancel={closeDialog}
            onDelete={id =>
              void handleDestructiveAction(
                () => deleteSetlistFolder(id),
                "Could not delete folder"
              )
            }
          />
        );

      case "remove-membership":
        return (
          <DeleteModal
            itemId={dialog.setlist.id}
            title={
              `Remove "${dialog.setlist.name}"?`
            }
            message={
              "This removes the setlist from this " +
              "folder only. The setlist and its other " +
              "folder memberships will be preserved."
            }
            confirmLabel="Remove"
            onCancel={closeDialog}
            onDelete={id =>
              void handleDestructiveAction(
                () =>
                  removeSetlistFromFolder(
                    id,
                    dialog.folderId
                  ),
                "Could not remove setlist"
              )
            }
          />
        );
    }
  };

  // ----------------------------------
  // Main screen.
  // ----------------------------------

  return (
    <ScreenGuide id="setlists" enabled={initialised && location.type==="root" && dialog.type==="none" && !selectionMode} actionLabel="Create a setlist" onAction={openCreateSetlist} steps={[{target:"search",title:"Find setlists",body:"Search for setlists and folders."},{target:"sortMenu",title:"Sort setlists",body:"Change the order of your setlists."},{target:"addMenu",title:"Create your first setlist",body:"Create a setlist for your next rehearsal or performance."}]}>
    <ScreenGuide id="setlistFolders" enabled={location.type==="folder" && !searching && !selectionMode && dialog.type==="none"} steps={[{target:"breadcrumbs",title:"Navigate folders",body:"Use the breadcrumb trail to return to a parent folder or the root."}]}>
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      {selectionMode ? (
        <SetlistsSelectionHeader
          selectedCount={selectedCount}
          totalCount={visibleSetlists.length}
          onCancel={exitSelectionMode}
          onSelectAll={toggleSelectAll}
        />
      ) : (
        <SetlistsHeader
          title={title}
          onBack={handleBack}
          searchOpen={searchOpen}
          onToggleSearch={() => {
            if (searchOpen) {
              closeSearch();
            } else {
              setSearchOpen(true);
            }
          }}
          sortMenu={
            <SetlistsSortMenu
              value={sortMode}
              onChange={setSortMode}
            />
          }
          addMenu={
            !virtualFolder?<SetlistsAddMenu
              onCreateSetlist={openCreateSetlist}
              onAddExisting={currentFolderId !== null ? openInsertSetlists : undefined}
              onCreateFolder={openCreateFolder}
              allowCreateFolder={
                location.type !== "all"
              }
            />:undefined
          }
        />
      )}

      {cloudView&&!selectionMode&&<View style={{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingVertical:5}}><Text style={{flex:1,color:colors.secondaryText,fontSize:13}}>{cloudBrowser.remoteOnly.length} cloud-only setlists</Text><TouchableOpacity disabled={cloudBusy} accessibilityRole="button" accessibilityLabel="Refresh cloud setlists" onPress={()=>{void runCloud(()=>refreshCloud());}} style={{padding:8}}>{cloudBusy?<ActivityIndicator color={colors.accent}/>:<Ionicons name="sync-outline" size={22} color={colors.accent}/>}</TouchableOpacity></View>}
      <SetlistsSearchBar
        visible={searchOpen && !selectionMode}
        value={search}
        onChangeText={setSearch}
        setlistCount={unifiedSetlists.length}
        folderCount={visibleFolders.length}
      />

      {!searching && !selectionMode && (
        <GuideTarget name="breadcrumbs"><SetlistsBreadcrumb
          breadcrumbs={breadcrumbs}
          onRootPress={() =>
            navigateToLocation({
              type: "root",
            })
          }
          onFolderPress={folderId =>
            navigateToLocation({
              type: "folder",
              folderId,
            })
          }
        /></GuideTarget>
      )}

      <View
        style={[
          styles.divider,
          {
            backgroundColor: colors.separator,
          },
        ]}
      />

      {!initialised ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color={colors.accent}
          />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={rows}
          keyExtractor={item => item.key}
          renderItem={renderRow}
          refreshing={loading}
          onRefresh={loadCollections}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.listContent,
            {
              paddingBottom: selectionMode
                ? 12
                : insets.bottom + 24,
            },
          ]}
          ListHeaderComponent={
            loadError ? (
              <Text
                style={[
                  styles.loadError,
                  {
                    color: colors.danger,
                  },
                ]}
              >
                {loadError} Pull down to retry.
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            !loading && !loadError && virtualFolder ? <Text style={{color:colors.secondaryText,padding:16}}>No setlists in this cloud folder.</Text> : !loading && !loadError ? (
              <SetlistsEmptyState
                location={location}
                searching={searching}
                onAddExisting={currentFolderId !== null && !virtualFolder ? openInsertSetlists : undefined}
                onCreateSetlist={
                  openCreateSetlist
                }
                onCreateFolder={
                  location.type !== "all"
                    ? openCreateFolder
                    : undefined
                }
                onClearSearch={() =>
                  setSearch("")
                }
              />
            ) : undefined
          }
          extraData={{selectedIds,cloudBusy}}
        />
      )}

      {selectionMode && (
        <SetlistsSelectionBar
          selectedCount={selectedCount}
          allowMove={allowBulkMove}
          allowRemove={allowBulkRemove}
          onAction={setBulkAction}
        />
      )}

      {bulkAction !== null && (
        <SetlistBulkActionModal
          action={bulkAction}
          setlists={selectedSetlists}
          folders={folders}
          sourceFolderId={currentFolderId}
          onCancel={() => setBulkAction(null)}
          onConfirm={handleBulkAction}
        />
      )}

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

  divider: {
    height: StyleSheet.hairlineWidth,
  },

  listContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  sectionHeading: {
    fontSize: 14,
    fontWeight: "600",
    marginTop: 8,
    marginBottom: 10,
    paddingHorizontal: 2,
  },

  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  loadError: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
    padding: 12,
    textAlign: "center",
  },
});
