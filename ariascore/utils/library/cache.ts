import type {
  MusicItemWithAllData,
} from "../../types";

let cachedCatalogue:
  MusicItemWithAllData[] | null = null;

export const getCachedCatalogue = () =>
  cachedCatalogue;

export const setCachedCatalogue = (
  items: MusicItemWithAllData[]
): void => {
  cachedCatalogue = items;
};

export const clearCachedCatalogue = (): void => {
  cachedCatalogue = null;
};