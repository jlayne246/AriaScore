
import type {
  MusicItemWithAllData,
} from "../../types";

import type {
  LibraryCollection,
  LibraryFilters,
  LibrarySearchScope,
  LibraryQuery,
  LibraryCategoryType,
} from "./types";

import {
  getScoreTitle,
  getScoreContributors,
} from "./attribution";

import {
  getScoreCategoryValues,
  matchesBrowseSelection,
  normalizeCategoryValue,
} from "./categories";

const normalizeSearchValue = (
  value?: string | null
): string => {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
};

/**
 * Applies the primary Library collection.
 */
export const filterByCollection = (
  items: MusicItemWithAllData[],
  collection: LibraryCollection
): MusicItemWithAllData[] => {
  switch (collection) {
    case "favourites":
      return items.filter(
        item => item.is_favourite === 1
      );

    case "recent":
      return items.filter(
        item => !!item.last_opened_at
      );

    case "all":
    default:
      return items;
  }
};

/**
 * Determines whether a score matches a text query
 * within the selected search scope.
 */
export const matchesLibrarySearch = (
  item: MusicItemWithAllData,
  searchQuery: string,
  scope: LibrarySearchScope = "any"
): boolean => {
  const query =
    normalizeSearchValue(searchQuery);

  if (!query) return true;

  const metadata = item.metadata;

  const title =
    getScoreTitle(item);

  const contributors =
    getScoreContributors(item);

  const setlists =
    item.setlists ?? [];

  const labels =
    metadata?.labels ?? [];

  let fields: (string | null | undefined)[];

  switch (scope) {
    case "title":
      fields = [title];
      break;

    case "creator":
      fields = contributors;
      break;

    case "setlist":
      fields = setlists;
      break;

    case "any":
    default:
      fields = [
        title,
        item.original_filename,
        ...contributors,
        metadata?.genre,
        metadata?.document_type,
        metadata?.key_signature,
        metadata?.time_signature,
        ...labels,
        ...setlists,
      ];
      break;
  }

  const searchableFields =
    fields.map(normalizeSearchValue);

  const terms = query
    .split(/\s+/)
    .filter(Boolean);

  return terms.every(term =>
    searchableFields.some(
      field => field.includes(term)
    )
  );
};

/**
 * Matches selected values within a single
 * metadata filter group.
 *
 * Multiple values within the same group use OR.
 */
const matchesCategoryFilter = (
  item: MusicItemWithAllData,
  type: LibraryCategoryType,
  selectedValues: string[]
): boolean => {
  if (selectedValues.length === 0) {
    return true;
  }

  const selected = new Set(
    selectedValues.map(
      normalizeCategoryValue
    )
  );

  return getScoreCategoryValues(
    item,
    type
  ).some(value =>
    selected.has(
      normalizeCategoryValue(value)
    )
  );
};

/**
 * Separate filter groups are combined using AND.
 */
export const matchesLibraryFilters = (
  item: MusicItemWithAllData,
  filters: LibraryFilters
): boolean => {
  return (
    matchesCategoryFilter(
      item,
      "creator",
      filters.creators
    ) &&
    matchesCategoryFilter(
      item,
      "documentType",
      filters.documentTypes
    ) &&
    matchesCategoryFilter(
      item,
      "genre",
      filters.genres
    ) &&
    matchesCategoryFilter(
      item,
      "label",
      filters.labels
    ) &&
    matchesCategoryFilter(
      item,
      "setlist",
      filters.setlists
    )
  );
};

export const getActiveFilterCount = (
  filters: LibraryFilters
): number => {
  return (
    filters.creators.length +
    filters.documentTypes.length +
    filters.genres.length +
    filters.labels.length +
    filters.setlists.length
  );
};

export const hasActiveLibraryFilters = (
  filters: LibraryFilters
): boolean => {
  return getActiveFilterCount(filters) > 0;
};

/**
 * Applies the complete Library filtering pipeline.
 * Sorting is performed separately.
 */
export const filterLibraryMusic = (
  items: MusicItemWithAllData[],
  query: LibraryQuery
): MusicItemWithAllData[] => {
  const collectionItems =
    filterByCollection(
      items,
      query.collection
    );

  return collectionItems.filter(
    item =>
      matchesBrowseSelection(
        item,
        query.browseSelection
      ) &&
      matchesLibraryFilters(
        item,
        query.filters
      ) &&
      matchesLibrarySearch(
        item,
        query.searchQuery,
        query.searchScope
      )
  );
};
