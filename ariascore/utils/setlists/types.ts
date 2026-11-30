import type {
  SetlistFolder,
  SetlistFolderSummary,
} from "../../types";

export type SetlistSortMode =
  | "name"
  | "updated"
  | "opened"
  | "scores";

export type SetlistLocation =
  | { type: "root" }
  | { type: "all" }
  | {
      type: "folder";
      folderId: number;
    };

export interface SetlistSummary {
  id: number;
  name: string;
  description?: string | null;

  item_count: number;
  total_pages: number;

  created_at?: string | null;
  updated_at?: string | null;
  last_opened_at?: string | null;
}

export interface SetlistWithFolders
  extends SetlistSummary {
  folder_ids: number[];
}

export interface SetlistFolderTreeNode
  extends SetlistFolderSummary {
  children: SetlistFolderTreeNode[];
}

export interface SetlistFolderBreadcrumb {
  id: number;
  name: string;
}

export interface DuplicateSetlistOptions {
  name: string;
  copyReaderSettings: boolean;
  copyFolderMemberships: boolean;
}

export type {
  SetlistFolder,
  SetlistFolderSummary,
};