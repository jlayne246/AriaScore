import type { MusicMetadata } from "../types";
import { insertMusic, saveCompleteMetadata, musicExistsByUri, metadataExists, deleteMusic } from "./database";
import { UploadLocalPDF } from "./fileUtils";
import AriaScorePdfRenderer from "../native/AriaScorePdfRenderer";

export async function registerImportedScore(uri: string, filename: string, metadata: Omit<MusicMetadata, "id">, labels: string[] = []) {
  const id = await insertMusic(metadata.title, uri, filename, [], metadata.created_at);
  try {
    await saveCompleteMetadata(id, metadata, labels);
  } catch (error) {
    await deleteMusic(id).catch(console.warn);
    throw error;
  }
  return id;
}

export async function quickImportScore() {
  const file = await UploadLocalPDF();
  if (!file) return null;
  const title = (file.originalFilename.split("/").pop() || "").replace(/\.pdf$/i, "").trim() || "Untitled";
  if (await musicExistsByUri(file.uri) || await metadataExists(title, "", "")) {
    throw new Error("A score with this filename or title already exists. Import from Library to choose a different title.");
  }
  const now = new Date().toISOString();
  const page_count = await AriaScorePdfRenderer.getPageCount(file.uri);
  if (!page_count) throw new Error("The selected PDF has no readable pages.");
  const musicId = await registerImportedScore(file.uri, file.originalFilename, {
    title, document_type: "Single Work", composer: "", arranger: "", editor: "", publisher: "",
    genre: "", key_signature: "", time_signature: "", page_count, created_at: now, updated_at: now,
  });
  return { uri: file.uri, musicId };
}
