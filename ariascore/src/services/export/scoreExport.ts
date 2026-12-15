import { PDFDocument } from "pdf-lib";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as Crypto from "expo-crypto";
import { exportFile } from "../../../native/AriaScoreFileExporter";
import { scoreExportFilename } from "./scoreExportFilename";

export type ScoreExportResult = "saved" | "shared" | "cancelled";

export type PageRange = { start: number; end: number };

export async function createExcerpt(source: string, range: PageRange): Promise<string> {
  const pdf = await PDFDocument.load(source);
  if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 1 || range.end < range.start || range.end > pdf.getPageCount()) {
    throw new Error("Invalid PDF page range.");
  }
  const result = await PDFDocument.create();
  const indices = Array.from({ length: range.end - range.start + 1 }, (_, i) => range.start - 1 + i);
  const pages = await result.copyPages(pdf, indices);
  pages.forEach(page => result.addPage(page));
  return result.saveAsBase64();
}

export async function exportScore(
  sourceUri: string,
  title: string,
  destination: "save" | "share",
  range?: PageRange,
): Promise<ScoreExportResult> {
  if (!range) return exportOriginalScore(sourceUri, title, destination);
  if (!FileSystem.cacheDirectory) throw new Error("Export cache unavailable.");
  const directory = FileSystem.cacheDirectory + "excerpt-" + Crypto.randomUUID() + "/";
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const uri = directory + "excerpt.pdf";
  try {
    const source = await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });
    const excerpt = await createExcerpt(source, range);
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
  const info = await FileSystem.getInfoAsync(sourceUri);
  if (!info.exists || info.isDirectory) throw new Error("Source PDF unavailable.");
  const filename = scoreExportFilename(title);

  if (destination === "save") {
    if (Platform.OS !== "android") throw new Error("Direct folder export is only supported on Android.");
    const saf = FileSystem.StorageAccessFramework;
    const permission = await saf.requestDirectoryPermissionsAsync();
    if (!permission.granted) return "cancelled";
    // SAF appends the extension associated with the MIME type when needed.
    const uri = await saf.createFileAsync(permission.directoryUri, filename.slice(0, -4), "application/pdf");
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
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: "Share score",
    });
  } catch (error) {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => {});
    throw error;
  }
  // The share API does not report whether the recipient saved the file.
  return "shared";
}
