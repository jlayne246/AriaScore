import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as Crypto from "expo-crypto";
import { exportFile } from "../../../native/AriaScoreFileExporter";
import { scoreExportFilename } from "./scoreExportFilename";

export type ScoreExportResult = "saved" | "shared" | "cancelled";

import type { Annotation } from "../annotations/types";
import { createAnnotatedPdf } from "./annotatedPdf";
import { createExcerpt, type PageRange } from "./pdfExcerpt";
export type { PageRange } from "./pdfExcerpt";

export async function exportScore(
  sourceUri: string,
  title: string,
  destination: "save" | "share",
  range?: PageRange,
  annotations?: Annotation[],
): Promise<ScoreExportResult> {
  if (!range && annotations === undefined) return exportOriginalScore(sourceUri, title, destination);
  if (!FileSystem.cacheDirectory) throw new Error("Export cache unavailable.");
  const directory = FileSystem.cacheDirectory + "excerpt-" + Crypto.randomUUID() + "/";
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const uri = directory + "excerpt.pdf";
  try {
    const source = await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });
    const excerpt = annotations !== undefined ? await createAnnotatedPdf(source, annotations, range) : await createExcerpt(source, range!);
    await FileSystem.writeAsStringAsync(uri, excerpt, { encoding: FileSystem.EncodingType.Base64 });
    return await exportOriginalScore(uri, title, destination);
  } finally {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => {});
  }
}

export async function exportOriginalScore(
  sourceUri: string,
  title: string,
  destination: "save" | "share",
): Promise<ScoreExportResult> {
  return exportDocumentFile(sourceUri, scoreExportFilename(title), "pdf", destination);
}

export async function exportDocumentFile(sourceUri: string, filename: string, kind: "pdf" | "zip" | "ics", destination: "save" | "share"): Promise<ScoreExportResult> {
  const mimeType = kind === "zip" ? "application/zip" : kind === "ics" ? "text/calendar" : "application/pdf";
  const info = await FileSystem.getInfoAsync(sourceUri);
  if (!info.exists || info.isDirectory) throw new Error("Export file unavailable.");

  if (destination === "save") {
    if (Platform.OS !== "android") throw new Error("Direct folder export is only supported on Android.");
    const saf = FileSystem.StorageAccessFramework;
    const permission = await saf.requestDirectoryPermissionsAsync();
    if (!permission.granted) return "cancelled";
    // SAF appends the extension associated with the MIME type when needed.
    const uri = await saf.createFileAsync(permission.directoryUri, filename.slice(0, -4), mimeType);
    try {
      await exportFile(sourceUri, uri);
    } catch (error) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      throw error;
    }
    return "saved";
  }

  if (!(await Sharing.isAvailableAsync()) || !FileSystem.cacheDirectory) {
    throw new Error("File sharing is unavailable.");
  }

  // Use a named temporary copy, never expose or rename the managed source.
  // Retain recent copies because Android receivers may read after the share sheet closes.
  const root = FileSystem.cacheDirectory + "score-exports/";
  await FileSystem.makeDirectoryAsync(root, { intermediates: true });
  const previous = await FileSystem.readDirectoryAsync(root).catch(() => []);
  for (const entry of previous) {
    const age = Date.now() - Number(entry.split("-")[0]);
    if (Number.isFinite(age) && age > 24 * 60 * 60 * 1000) {
      await FileSystem.deleteAsync(root + entry, { idempotent: true }).catch(() => {});
    }
  }
  const directory = root + Date.now() + "-" + Crypto.randomUUID() + "/";
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const temporaryUri = directory + encodeURIComponent(filename);
  try {
    await FileSystem.copyAsync({ from: sourceUri, to: temporaryUri });
    await Sharing.shareAsync(temporaryUri, {
      mimeType,
      UTI: kind === "zip" ? "public.zip-archive" : kind === "ics" ? "com.apple.ical.ics" : "com.adobe.pdf",
      dialogTitle: "Share export",
    });
  } catch (error) {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => {});
    throw error;
  }
  // The share API does not report whether the recipient saved the file.
  return "shared";
}
