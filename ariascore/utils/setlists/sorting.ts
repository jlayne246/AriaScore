
import type {
  SetlistSortMode,
  SetlistSummary,
  SetlistFolderSummary,
} from "./types";

function dateValue(
  value?: string | null
): number {

  if (!value) return 0;

  const timestamp =
    new Date(value).getTime();

  return Number.isFinite(timestamp)
    ? timestamp
    : 0;
}

export function sortSetlists<
  T extends SetlistSummary
>(
  items: T[],
  sortMode: SetlistSortMode
): T[] {

  return [...items].sort((a, b) => {
    let result = 0;

    switch (sortMode) {
      case "opened":
        result =
          dateValue(b.last_opened_at) -
          dateValue(a.last_opened_at);
        break;

      case "updated":
        result =
          dateValue(b.updated_at) -
          dateValue(a.updated_at);
        break;

      case "scores":
        result =
          b.item_count - a.item_count;
        break;

      case "name":
      default:
        break;
    }

    return (
      result ||
      a.name.localeCompare(
        b.name,
        undefined,
        {
          sensitivity: "base",
          numeric: true,
        }
      ) ||
      a.id - b.id
    );
  });
}

export function sortSetlistFolders(
  folders: SetlistFolderSummary[]
): SetlistFolderSummary[] {

  return [...folders].sort(
    (a, b) =>
      a.name.localeCompare(
        b.name,
        undefined,
        {
          sensitivity: "base",
          numeric: true,
        }
      ) || a.id - b.id
  );
}
