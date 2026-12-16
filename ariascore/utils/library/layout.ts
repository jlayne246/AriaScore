import type { MusicItemWithAllData } from "../../types";
import type { LibrarySection } from "./types";

export const LIBRARY_LIST_TOP_PADDING = 4;
export const LIBRARY_LIST_BOTTOM_PADDING = 24;
export const LIBRARY_CARD_SPACING = 12;

export type LibraryRow =
  | { type: "header"; key: string; title: string }
  | { type: "score"; key: string; score: MusicItemWithAllData };

export function buildLibraryLayout(
  sections: readonly LibrarySection[],
  fontScale: number
) {
  // Scale the text budget for accessibility while keeping each row type uniform.
  const headerHeight = Math.max(36, 18 + Math.ceil(18 * fontScale));
  const cardHeight = Math.max(133, 52 + Math.ceil(90 * fontScale));
  const rows: LibraryRow[] = [];
  const frames: { index: number; length: number; offset: number }[] = [];
  const stickyHeaderIndices: number[] = [];
  const headerIndices = new Map<string, number>();
  let offset = LIBRARY_LIST_TOP_PADDING;

  function append(row: LibraryRow, length: number) {
    frames.push({ index: rows.length, length, offset });
    rows.push(row);
    offset += length;
  }

  for (const { title, data } of sections) {
    if (title) {
      headerIndices.set(title, rows.length);
      stickyHeaderIndices.push(rows.length);
      append({ type: "header", key: `header:${title}`, title }, headerHeight);
    }

    data.forEach((score, index) => {
      const key = score.cloud ? `score:cloud:${score.cloud.cloudId}` : score.id == null
        ? `score:uri:${JSON.stringify([title, score.uri, index])}`
        : `score:id:${score.id}`;
      append(
        { type: "score", key, score },
        cardHeight + LIBRARY_CARD_SPACING
      );
    });
  }

  return {
    rows,
    frames,
    stickyHeaderIndices,
    headerIndices,
    headerHeight,
    cardHeight,
    endOffset: offset,
  };
}
