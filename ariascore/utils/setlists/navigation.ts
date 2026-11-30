
import type {
  SetlistFolderSummary,
  SetlistWithFolders,
  SetlistLocation,
  SetlistFolderBreadcrumb,
} from "./types";

/**
 * Retrieve folders visible at the
 * current browser location.
 */
export function getVisibleFolders(
  folders: SetlistFolderSummary[],
  location: SetlistLocation
): SetlistFolderSummary[] {

  if (location.type === "all") {
    return [];
  }

  const parentId =
    location.type === "folder"
      ? location.folderId
      : null;

  return folders.filter(
    folder => folder.parent_id === parentId
  );
}

/**
 * Retrieve setlists visible at the
 * current browser location.
 */
export function getVisibleSetlists(
  setlists: SetlistWithFolders[],
  location: SetlistLocation
): SetlistWithFolders[] {

  switch (location.type) {
    case "all":
      return setlists;

    case "folder":
      return setlists.filter(
        setlist =>
          setlist.folder_ids.includes(
            location.folderId
          )
      );

    case "root":
      return setlists.filter(
        setlist =>
          setlist.folder_ids.length === 0
      );
  }
}

/**
 * Build breadcrumbs for a folder.
 */
export function getFolderBreadcrumbs(
  folderId: number,
  folders: SetlistFolderSummary[]
): SetlistFolderBreadcrumb[] {

  const folderMap = new Map(
    folders.map(
      folder => [folder.id, folder]
    )
  );

  const breadcrumbs:
    SetlistFolderBreadcrumb[] = [];

  const visited = new Set<number>();

  let currentId: number | null = folderId;

  while (currentId !== null) {

    if (visited.has(currentId)) {
      break;
    }

    visited.add(currentId);

    const folder =
      folderMap.get(currentId);

    if (!folder) {
      break;
    }

    breadcrumbs.unshift({
      id: folder.id,
      name: folder.name,
    });

    currentId = folder.parent_id;
  }

  return breadcrumbs;
}

/**
 * Determine the previous browser location.
 *
 * Null means the user is already at root.
 */
export function getParentLocation(
  location: SetlistLocation,
  folders: SetlistFolderSummary[]
): SetlistLocation | null {

  if (location.type === "root") {
    return null;
  }

  if (location.type === "all") {
    return { type: "root" };
  }

  const folder = folders.find(
    item => item.id === location.folderId
  );

  if (
    !folder ||
    folder.parent_id === null
  ) {
    return { type: "root" };
  }

  return {
    type: "folder",
    folderId: folder.parent_id,
  };
}
