import { dashboardCollectionCounts } from "../collectionCounts";
import type { CloudView } from "../../../src/services/cloud/drive/liveLibrary";
import type { MusicItemWithAllData } from "../../../types";

describe("dashboard all-location totals", () => {
  const local: MusicItemWithAllData[] = [{ id: 1, title: "Local", uri: "file:///local.pdf", original_filename: "local.pdf", created_at: "", is_favourite: 0, setlists: [], metadata: null }];
  const setlists = [{ id: 2 }];
  const cloud: CloudView = {
    binding: { accountId: "a", account: "a", rootId: "root", enabled: true }, quota: {},
    local: [{ id: 1, cloudId: "a", title: "Local" }],
    remote: [
      { id: "a", title: "Local", status: "on-device", revisionId: "r1" },
      { id: "b", title: "Remote", status: "cloud-only", revisionId: "r2" },
    ],
    localSetlists: [{ id: 2, cloudId: "set-a", name: "Local" }],
    remoteSetlists: [{ id: "set-a", name: "Local", revisionId: "s1", status: "on-device", entryCount: 1 }, { id: "set-b", name: "Remote", revisionId: "s2", status: "cloud-only", entryCount: 0 }],
  };
  it("includes cloud-only items without counting linked copies twice", () => {
    expect(dashboardCollectionCounts(local, setlists, cloud)).toEqual({ totalScores: 2, totalSetlists: 2 });
  });
  it("reflects local changes and ignores remote data when disconnected", () => {
    expect(dashboardCollectionCounts([], [], null)).toEqual({ totalScores: 0, totalSetlists: 0 });
    expect(dashboardCollectionCounts(local, setlists, null)).toEqual({ totalScores: 1, totalSetlists: 1 });
    expect(dashboardCollectionCounts([], [], cloud)).toEqual({ totalScores: 2, totalSetlists: 2 });
  });
});
