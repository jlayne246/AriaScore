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
  Alert,
  BackHandler,
  Keyboard,
  ActivityIndicator,
  StyleSheet,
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
      folder: SetlistFolderSummary;
    }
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

          // Recover if the current folder
          // no longer exists.
          setLocation(previous => {
            if (
              previous.type === "folder" &&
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
    }, [loadCollections])
  );

  // ----------------------------------
  // Current browser location.
  // ----------------------------------

  const currentFolderId =
    location.type === "folder"
      ? location.folderId
      : null;

  const folderMap = useMemo(
    () =>
      new Map(
        folders.map(folder => [
          folder.id,
          folder,
        ])
      ),
    [folders]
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
            folders
          )
        : [],
    [currentFolderId, folders]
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
      folders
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
    folders,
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
      ? folders.filter(folder =>
          folder.name.toLowerCase().includes(query)
        )
      : getVisibleFolders(
          folders,
          location
        );

    return sortSetlistFolders(results);
  }, [
    folders,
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
        folders
      )
        .map(folder => folder.name)
        .join(" / ");
    },
    [folders]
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
      setlists.length > 0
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

    if (visibleSetlists.length > 0) {
      result.push({
        type: "heading",
        key: "setlists-heading",
        title: "Setlists",
      });

      for (const setlist of visibleSetlists) {
        result.push({
          type: "setlist",
          key: `setlist-${setlist.id}`,
          setlist,
        });
      }
    }

    return result;
  }, [
    searching,
    location,
    setlists.length,
    visibleFolders,
    visibleSetlists,
  ]);

  // ----------------------------------
  // Dialog management.
  // ----------------------------------

  const closeDialog = useCallback(() => {
    setDialog({ type: "none" });
  }, []);

  const openCreateSetlist = () => {
    Keyboard.dismiss();

    setDialog({
      type: "create-setlist",
      folderId: currentFolderId,
    });
  };

  const openInsertSetlists = () => {
    if (currentFolderId === null) return;
    Keyboard.dismiss();
    setDialog({ type: "insert-setlists", folderId: currentFolderId });
  };

  const openCreateFolder = () => {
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

      Alert.alert(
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

      Alert.alert(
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

  const renderRow = ({
    item,
  }: {
    item: BrowserRow;
  }) => {
    switch (item.type) {
      case "all":
        return (
          <AllSetlistsCard
            count={setlists.length}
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

      case "setlist": {
        const setlist = item.setlist;

        const canRemoveMembership =
          !searching &&
          currentFolderId !== null &&
          setlist.folder_ids.includes(
            currentFolderId
          );

        return (
          <SetlistCard
            item={setlist}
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
              "This permanently removes the setlist " +
              "from all folders, but not the scores " +
              "in your library."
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
            <SetlistsAddMenu
              onCreateSetlist={openCreateSetlist}
              onAddExisting={currentFolderId !== null ? openInsertSetlists : undefined}
              onCreateFolder={openCreateFolder}
              allowCreateFolder={
                location.type !== "all"
              }
            />
          }
        />
      )}

      <SetlistsSearchBar
        visible={searchOpen && !selectionMode}
        value={search}
        onChangeText={setSearch}
        setlistCount={visibleSetlists.length}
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
            !loading && !loadError ? (
              <SetlistsEmptyState
                location={location}
                searching={searching}
                onAddExisting={currentFolderId !== null ? openInsertSetlists : undefined}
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
          extraData={selectedIds}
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
