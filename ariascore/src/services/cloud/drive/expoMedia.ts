import { File } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import { randomUUID } from "expo-crypto";
import type { RevisionFiles } from "../syncEngine";
import type { DriveMedia } from "./GoogleDriveProvider";

export async function fingerprintFile(uri: string): Promise<{ sha256: string; bytes: number }> {
  const file = new File(uri);
  if (!file.exists) throw new Error("Local cloud file unavailable");
  const bytes = file.size;
  if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error("Unknown cloud file size");
  const sha256 = await file.digest("SHA-256");
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error("Invalid local file digest");
  if (!file.exists || file.size !== bytes) throw new Error("File changed while hashing");
  return { sha256, bytes };
}

export const expoRevisionFiles: RevisionFiles = {
  async allocate() {
    if (!FS.cacheDirectory) throw new Error("Cloud temporary directory unavailable");
    return FS.cacheDirectory + "ariascore-cloud-" + randomUUID();
  },
  async writeText(uri, text) { await FS.writeAsStringAsync(uri, text); },
  async readText(uri, maxBytes) {
    const info = await FS.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || info.size > maxBytes) throw new Error("Cloud revision missing or too large");
    return FS.readAsStringAsync(uri);
  },
  async remove(uri) { await FS.deleteAsync(uri, { idempotent: true }); },
};

/** Native raw-byte transfer. Interrupted byte transfers currently restart. */
export const expoDriveMedia: DriveMedia = {
  fingerprint: fingerprintFile,
  async put(uri, sessionUrl, mimeType) {
    const response = await FS.uploadAsync(sessionUrl, uri, {
      httpMethod: "PUT",
      uploadType: FS.FileSystemUploadType.BINARY_CONTENT,
      headers: { "Content-Type": mimeType },
    });
    if (response.status < 200 || response.status >= 300) throw new Error("Drive media upload failed (" + response.status + ")");
  },
  async download(url, token, destinationUri) {
    const response = await FS.downloadAsync(url, destinationUri, {
      headers: { Authorization: "Bearer " + token },
    });
    if (response.status !== 200) throw new Error("Drive media download failed (" + response.status + ")");
  },
};
