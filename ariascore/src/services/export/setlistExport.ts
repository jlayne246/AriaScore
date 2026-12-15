import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import type { SetlistEntryWithMusic } from "../../../types";
import { loadAnnotations } from "../annotations/annotationRepository";
import { createSetlistPdf, type SetlistPdfInput } from "./setlistPdf";
import { exportOriginalScore, type ScoreExportResult } from "./scoreExport";

export async function exportSetlistPdf(entries: SetlistEntryWithMusic[], title: string, annotated: boolean, destination: "save" | "share", onProgress: (completed: number) => void): Promise<ScoreExportResult> {
  if (!FileSystem.cacheDirectory) throw new Error("Export cache unavailable.");
  if (!entries.length) throw new Error("The setlist is empty.");
  const directory = FileSystem.cacheDirectory + "setlist-export-" + Crypto.randomUUID() + "/";
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const uri = directory + "setlist.pdf";
  async function* inputs(): AsyncGenerator<SetlistPdfInput> {
    for (const [i, entry] of entries.entries()) {
      const sourceUri = entry.music.uri;
      const name = entry.entry_title || entry.music.metadata?.title || entry.music.title || "Score " + (i+1);
      if (!sourceUri) throw new Error(name + ": missing source PDF.");
      let input: SetlistPdfInput;
      try {
        const source = await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });
        input = { source, title: name, startPage: entry.start_page ?? undefined, endPage: entry.end_page ?? undefined, annotations: annotated ? await loadAnnotations(entry.music_id) : undefined };
      } catch (error) {
        throw new Error(name + ": " + (error instanceof Error ? error.message : "Unable to load score."));
      }
      yield input;
      onProgress(i + 1);
    }
  }
  try {
    const data = await createSetlistPdf(inputs());
    await FileSystem.writeAsStringAsync(uri, data, { encoding: FileSystem.EncodingType.Base64 });
    return await exportOriginalScore(uri, title + (annotated ? " - Annotated" : ""), destination);
  } finally {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => {});
  }
}
