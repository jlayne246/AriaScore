import type { MusicItemWithAllData } from "../../types";
import type { CloudView } from "../../src/services/cloud/drive/liveLibrary";
import { mergeCloudCatalogue } from "../library/cloudCatalogue";

/** Match the Library's all-locations view and the Setlists all-collections
 * view, counting linked local/cloud copies just once. */
export function dashboardCollectionCounts(
  music: MusicItemWithAllData[],
  setlists: { id: number }[],
  cloud: CloudView | null
) {
  const localIds = new Set(setlists.map(item => item.id));
  const linked = new Set((cloud?.localSetlists ?? []).filter(item => localIds.has(item.id)).map(item => item.cloudId));
  const cloudOnly = (cloud?.remoteSetlists ?? []).filter(item => !linked.has(item.id));
  return {
    totalScores: mergeCloudCatalogue(music, cloud).length,
    totalSetlists: setlists.length + cloudOnly.length,
  };
}
