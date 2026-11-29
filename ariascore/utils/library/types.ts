
import type {
  LibraryFilter,
  MusicItemWithAllData,
} from "../../types";

export type LibraryCollection = LibraryFilter;

export type LibrarySearchScope =
  | "any"
  | "title"
  | "creator"
  | "setlist";

export type LibrarySortField =
  | "title"
  | "creator"
  | "dateAdded"
  | "lastOpened"
  | "pageCount";

export type LibrarySortDirection =
  | "asc"
  | "desc";

export interface LibrarySortOptions {
  field: LibrarySortField;
  direction: LibrarySortDirection;
}

export type LibraryCategoryType =
  | "creator"
  | "genre"
  | "documentType"
  | "label"
  | "setlist";

export interface LibraryCategory {
  type: LibraryCategoryType;
  value: string;
  label: string;
  count: number;
}

export interface LibraryBrowseSelection {
  type: LibraryCategoryType;
  value: string;
}

export interface LibraryFilters {
  documentTypes: string[];
  genres: string[];
  labels: string[];
  setlists: string[];
  creators: string[];
}

export interface LibraryQuery {
  collection: LibraryCollection;
  searchQuery: string;
  searchScope: LibrarySearchScope;
  browseSelection: LibraryBrowseSelection | null;
  filters: LibraryFilters;
  sort: LibrarySortOptions;
}

export interface LibrarySection {
  title: string;
  data: MusicItemWithAllData[];
}

export const DEFAULT_LIBRARY_SORT: LibrarySortOptions = {
  field: "title",
  direction: "asc",
};

export const DEFAULT_RECENT_SORT: LibrarySortOptions = {
  field: "lastOpened",
  direction: "desc",
};

export const LIBRARY_CATEGORY_LABELS: Record<
  LibraryCategoryType,
  string
> = {
  creator: "Composers / Editors",
  genre: "Genres",
  documentType: "Document Types",
  label: "Labels",
  setlist: "Setlists",
};

export const LIBRARY_SORT_LABELS: Record<
  LibrarySortField,
  string
> = {
  title: "Title",
  creator: "Composer / Editor",
  dateAdded: "Date added",
  lastOpened: "Last opened",
  pageCount: "Page count",
};

export const createEmptyLibraryFilters =
  (): LibraryFilters => ({
    documentTypes: [],
    genres: [],
    labels: [],
    setlists: [],
    creators: [],
  });

export const createDefaultLibraryQuery = (
  collection: LibraryCollection = "all"
): LibraryQuery => ({
  collection,
  searchQuery: "",
  searchScope: "any",
  browseSelection: null,
  filters: createEmptyLibraryFilters(),
  sort:
    collection === "recent"
      ? { ...DEFAULT_RECENT_SORT }
      : { ...DEFAULT_LIBRARY_SORT },
});
