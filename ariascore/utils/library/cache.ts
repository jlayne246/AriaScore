import type {
  MusicItemWithAllData,
} from "../../types";

let cachedCatalogue:
  MusicItemWithAllData[] | null = null;
let catalogueCacheGeneration = 0;

export const getCachedCatalogue = () =>
  cachedCatalogue;

export const getCatalogueCacheGeneration = () => catalogueCacheGeneration;

export const setCachedCatalogue = (
  items: MusicItemWithAllData[],
  generation = catalogueCacheGeneration
): void => {
  if (generation === catalogueCacheGeneration) cachedCatalogue = items;
};

export const clearCachedCatalogue = (): void => {
  catalogueCacheGeneration += 1;
  cachedCatalogue = null;
};