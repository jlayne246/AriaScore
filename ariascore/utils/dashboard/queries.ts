
import AsyncStorage from
  "@react-native-async-storage/async-storage";

import {
  getMusicWithAllData,
  getSetlistSummaries,
} from "../database";

import { listEvents } from "../../src/services/events/repository";
import { upcomingMusicEvents, type MusicEvent } from "../../src/services/events/model";
import { countActiveTargets, localToday } from "../../src/services/practice/repository";

import type {
  MusicItemWithAllData,
} from "../../types";

import {
  filterByCollection,
} from "../library/filters";

import {
  sortLibraryMusic,
} from "../library/sorting";

import {
  DEFAULT_LIBRARY_SORT,
  DEFAULT_RECENT_SORT,
} from "../library/types";

// -----------------------------
// Types
// -----------------------------

export type DashboardSetlist =
  Awaited<
    ReturnType<typeof getSetlistSummaries>
  >[number];

export interface DashboardReadingPosition {
  item: MusicItemWithAllData;
  currentPage: number;
  totalPages: number | null;
  hasSavedPosition: boolean;
}

export interface DashboardData {
  totalScores: number;
  totalFavourites: number;
  totalSetlists: number;
  totalPracticeTargets: number;
  upcomingEvents: MusicEvent[];

  continueReading:
    DashboardReadingPosition | null;

  favourites: MusicItemWithAllData[];
  recentlyOpened: MusicItemWithAllData[];
  setlists: DashboardSetlist[];
}

export interface DashboardQueryOptions {
  favouritesLimit?: number;
  recentLimit?: number;
  setlistsLimit?: number;
}

// -----------------------------
// Defaults
// -----------------------------

export const DEFAULT_DASHBOARD_LIMITS = {
  favourites: 10,
  recent: 10,
  setlists: 3,
};

export const createEmptyDashboardData =
  (): DashboardData => ({
    totalScores: 0,
    totalFavourites: 0,
    totalSetlists: 0,
    totalPracticeTargets: 0,
    upcomingEvents: [],

    continueReading: null,

    favourites: [],
    recentlyOpened: [],
    setlists: [],
  });

// -----------------------------
// Timestamp handling
// -----------------------------

const parseTimestamp = (
  value?: string | null
): number | null => {
  if (!value?.trim()) {
    return null;
  }

  const normalized = value.trim();

  // SQLite datetime('now') returns UTC
  // without an explicit timezone suffix.
  const isSQLiteTimestamp =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
      .test(normalized);

  const timestamp = Date.parse(
    isSQLiteTimestamp
      ? normalized.replace(" ", "T") + "Z"
      : normalized
  );

  return Number.isFinite(timestamp)
    ? timestamp
    : null;
};

// -----------------------------
// Reading position
// -----------------------------

export const getDashboardReadingPosition =
  async (
    item: MusicItemWithAllData
  ): Promise<DashboardReadingPosition> => {
    const metadataPageCount =
      item.metadata?.page_count;

    const totalPages =
      typeof metadataPageCount === "number" &&
      Number.isInteger(metadataPageCount) &&
      metadataPageCount > 0
        ? metadataPageCount
        : null;

    let currentPage = 1;
    let hasSavedPosition = false;

    try {
      const savedValue =
        await AsyncStorage.getItem(
          `pdf:lastPage:${item.uri}`
        );

      if (savedValue !== null) {
        const parsedPage =
          Number(savedValue);

        if (
          Number.isInteger(parsedPage) &&
          parsedPage >= 1
        ) {
          currentPage = parsedPage;
          hasSavedPosition = true;
        }
      }
    } catch (error) {
      console.error(
        "Failed to load dashboard reading position:",
        error
      );
    }

    if (totalPages !== null) {
      currentPage = Math.min(
        currentPage,
        totalPages
      );
    }

    return {
      item,
      currentPage,
      totalPages,
      hasSavedPosition,
    };
  };

// -----------------------------
// Setlist ordering
// -----------------------------

export const sortDashboardSetlists = (
  setlists: DashboardSetlist[]
): DashboardSetlist[] => {
  return [...setlists].sort((a, b) => {
    const aOpened =
      parseTimestamp(a.last_opened_at);

    const bOpened =
      parseTimestamp(b.last_opened_at);

    // Opened setlists precede unopened ones.
    if (aOpened !== null && bOpened === null) {
      return -1;
    }

    if (aOpened === null && bOpened !== null) {
      return 1;
    }

    // Most recently opened first.
    if (
      aOpened !== null &&
      bOpened !== null &&
      aOpened !== bOpened
    ) {
      return bOpened - aOpened;
    }

    // Otherwise, use the most recently
    // updated or created setlist.
    const aUpdated =
      parseTimestamp(a.updated_at) ??
      parseTimestamp(a.created_at) ??
      0;

    const bUpdated =
      parseTimestamp(b.updated_at) ??
      parseTimestamp(b.created_at) ??
      0;

    if (aUpdated !== bUpdated) {
      return bUpdated - aUpdated;
    }

    return (
      a.name.localeCompare(b.name) ||
      a.id - b.id
    );
  });
};

// -----------------------------
// Dashboard query
// -----------------------------

export const getDashboardData = async (
  options: DashboardQueryOptions = {}
): Promise<DashboardData> => {
  const {
    favouritesLimit =
      DEFAULT_DASHBOARD_LIMITS.favourites,

    recentLimit =
      DEFAULT_DASHBOARD_LIMITS.recent,

    setlistsLimit =
      DEFAULT_DASHBOARD_LIMITS.setlists,
  } = options;

  // Retrieve each dataset only once.
  const music =
    await getMusicWithAllData();

  const setlists =
    await getSetlistSummaries();

  const totalPracticeTargets =
    await countActiveTargets();

  const upcomingEvents = upcomingMusicEvents(await listEvents(), localToday());

  // Exclude incomplete records that
  // cannot be opened in the Reader.
  const availableMusic = music.filter(
    item =>
      item.id != null &&
      Boolean(item.uri)
  );

  const favouriteMusic =
    sortLibraryMusic(
      filterByCollection(
        availableMusic,
        "favourites"
      ),
      DEFAULT_LIBRARY_SORT
    );

  const recentMusic =
    sortLibraryMusic(
      filterByCollection(
        availableMusic,
        "recent"
      ).filter(
        item =>
          parseTimestamp(
            item.last_opened_at
          ) !== null
      ),
      DEFAULT_RECENT_SORT
    );

  const sortedSetlists =
    sortDashboardSetlists(setlists);

  const continueReading =
    recentMusic.length > 0
      ? await getDashboardReadingPosition(
          recentMusic[0]
        )
      : null;

  return {
    totalScores: availableMusic.length,
    totalFavourites: favouriteMusic.length,
    totalSetlists: setlists.length,
    totalPracticeTargets,
    upcomingEvents,

    continueReading,

    favourites: favouriteMusic.slice(
      0,
      favouritesLimit
    ),

    recentlyOpened: recentMusic.slice(
      0,
      recentLimit
    ),

    setlists: sortedSetlists.slice(
      0,
      setlistsLimit
    ),
  };
};
