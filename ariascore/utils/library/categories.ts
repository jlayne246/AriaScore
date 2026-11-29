
import type {
  MusicItemWithAllData,
} from "../../types";

import type {
  LibraryCategory,
  LibraryCategoryType,
  LibraryBrowseSelection,
} from "./types";

import {
  getScoreCreator,
  UNKNOWN_CREATOR,
} from "./attribution";

export const normalizeCategoryValue = (
  value: string
): string => {
  return value.trim().toLowerCase();
};

const uniqueValues = (
  values: (string | null | undefined)[]
): string[] => {
  const unique = new Map<string, string>();

  for (const value of values) {
    const cleaned = value?.trim();

    if (!cleaned) continue;

    const key =
      normalizeCategoryValue(cleaned);

    if (!unique.has(key)) {
      unique.set(key, cleaned);
    }
  }

  return [...unique.values()];
};

/**
 * Returns the metadata values associated with
 * a score for a particular category.
 */
export const getScoreCategoryValues = (
  item: MusicItemWithAllData,
  type: LibraryCategoryType
): string[] => {
  const metadata = item.metadata;

  switch (type) {
    case "creator":
      return [getScoreCreator(item)];

    case "genre":
      return uniqueValues([
        metadata?.genre,
      ]);

    case "documentType":
      return uniqueValues([
        metadata?.document_type,
      ]);

    case "label":
      return uniqueValues(
        metadata?.labels ?? []
      );

    case "setlist":
      return uniqueValues(
        item.setlists ?? []
      );

    default:
      return [];
  }
};

/**
 * Builds a list of distinct categories and the
 * number of scores belonging to each category.
 */
export const buildLibraryCategories = (
  items: MusicItemWithAllData[],
  type: LibraryCategoryType
): LibraryCategory[] => {
  const categories =
    new Map<string, LibraryCategory>();

  for (const item of items) {
    const values =
      getScoreCategoryValues(item, type);

    for (const value of values) {
      const key =
        normalizeCategoryValue(value);

      const existing = categories.get(key);

      if (existing) {
        existing.count += 1;
      } else {
        categories.set(key, {
          type,
          value: key,
          label: value,
          count: 1,
        });
      }
    }
  }

  return [...categories.values()].sort(
    (a, b) => {
      if (type === "creator") {
        const unknownKey =
          normalizeCategoryValue(
            UNKNOWN_CREATOR
          );

        if (
          a.value === unknownKey &&
          b.value !== unknownKey
        ) return 1;

        if (
          b.value === unknownKey &&
          a.value !== unknownKey
        ) return -1;
      }

      return a.label.localeCompare(
        b.label,
        undefined,
        {
          sensitivity: "base",
          numeric: true,
        }
      );
    }
  );
};

/**
 * Determines whether a score belongs to
 * the selected browsing category.
 */
export const matchesBrowseSelection = (
  item: MusicItemWithAllData,
  selection: LibraryBrowseSelection | null
): boolean => {
  if (!selection) return true;

  const target = normalizeCategoryValue(
    selection.value
  );

  return getScoreCategoryValues(
    item,
    selection.type
  ).some(
    value =>
      normalizeCategoryValue(value) === target
  );
};

export type LibraryCategoryGroups = Record<
  LibraryCategoryType,
  LibraryCategory[]
>;

/**
 * Generates all available browsing categories.
 */
export const buildAllLibraryCategories = (
  items: MusicItemWithAllData[]
): LibraryCategoryGroups => ({
  creator: buildLibraryCategories(
    items,
    "creator"
  ),

  genre: buildLibraryCategories(
    items,
    "genre"
  ),

  documentType: buildLibraryCategories(
    items,
    "documentType"
  ),

  label: buildLibraryCategories(
    items,
    "label"
  ),

  setlist: buildLibraryCategories(
    items,
    "setlist"
  ),
});
