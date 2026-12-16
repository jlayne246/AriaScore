import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import { zip } from "react-native-zip-archive";
import { setlistExportFilename, setlistEntryFilename } from "./scoreExportFilename";
import type { SetlistEntryWithMusic } from "../../../types";
import { loadVisibleAnnotations } from "../annotations/annotationRepository";
import { createSetlistPdf, type SetlistPdfInput } from "./setlistPdf";
import { exportDocumentFile, type ScoreExportResult } from "./scoreExport";

export async function exportSetlistPdf(entries: SetlistEntryWithMusic[], title: string, annotated: boolean, destination: "save" | "share", onProgress: (completed: number) => void, container: "pdf" | "zip" = "pdf"): Promise<ScoreExportResult> {
  if (!FileSystem.cacheDirectory) throw new Error("Export cache unavailable.");
  if (!entries.length) throw new Error("The setlist is empty.");
  const directory = FileSystem.cacheDirectory + "setlist-export-" + Crypto.randomUUID() + "/";
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const uri = directory + "setlist." + container;
  async function* inputs(): AsyncGenerator<SetlistPdfInput> {
    for (const [i, entry] of entries.entries()) {
      const sourceUri = entry.music.uri;
      const name = entry.entry_title || entry.music.metadata?.title || entry.music.title || "Score " + (i+1);
      if (!sourceUri) throw new Error(name + ": missing source PDF.");
      let input: SetlistPdfInput;
      try {
        const source = await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });
        input = { source, title: name, startPage: entry.start_page ?? undefined, endPage: entry.end_page ?? undefined, annotations: annotated ? await loadVisibleAnnotations(entry.music_id) : undefined };
      } catch (error) {
        throw new Error(name + ": " + (error instanceof Error ? error.message : "Unable to load score."));
      }
      yield input;
      onProgress(i + 1);
    }
  }
  try {
    if (container === "zip") {
      const folder = directory + "scores/";
      await FileSystem.makeDirectoryAsync(folder, { intermediates: true });
      let index = 0;
      for await (const input of inputs()) {
        // Full, unannotated entries can be preserved byte-for-byte.
        const data = !annotated && input.startPage == null && input.endPage == null ? input.source : await createSetlistPdf([input]);
        const filename = setlistEntryFilename(input.title, index++, entries.length);
        await FileSystem.writeAsStringAsync(folder + encodeURIComponent(filename), data, { encoding: FileSystem.EncodingType.Base64 });
      }
      const nativePath = (value: string) => decodeURIComponent(value.replace(/^file:\/\//, ""));
      await zip(nativePath(folder), nativePath(uri));
    } else {
      const data = await createSetlistPdf(inputs());
      await FileSystem.writeAsStringAsync(uri, data, { encoding: FileSystem.EncodingType.Base64 });
    }
    return await exportDocumentFile(uri, setlistExportFilename(title, annotated, container), container, destination);
  } finally {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => {});
  }
}
