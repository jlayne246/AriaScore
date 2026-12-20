import * as SQLite from "expo-sqlite";
import * as FS from "expo-file-system/legacy";
import { randomUUID } from "expo-crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { GoogleDriveClient, GoogleDriveProvider, DriveHttpError } from "./GoogleDriveProvider";
import { createDriveLedger, SQLiteDriveLedger } from "./driveLedger";
import { expoDriveMedia, expoRevisionFiles, fingerprintFile } from "./expoMedia";
import { authorizeGoogleDrive } from "./nativeAuth";
import { ScoreBlobService, validateScoreBlob } from "../scoreBlob";
import { decodeRevision } from "../revisionCodec";
import { createRevisionStore, RevisionStore } from "../revisionStore";
import { SyncEngine } from "../syncEngine";
import type { CloudScope } from "../outbox";
import type { CloudRevision } from "../types";

export interface DiagnosticsResult {
  account: string;
  folderId: string;
  quota: string;
  published: number;
  received: number;
  verified: number;
  previousPdfVerified: boolean;
}

const marker = "ariascoreDiagnostics";
type TestFolder = { id: string; name: string };
async function findTestRoot(client: GoogleDriveClient): Promise<TestFolder> {
  const roots: TestFolder[] = [];
  let pageToken: string | undefined;
  do {
    const page: { files?: TestFolder[]; nextPageToken?: string } = await client.json("/files", {
      q: "trashed=false and mimeType='application/vnd.google-apps.folder' and appProperties has { key='" + marker + "' and value='1' }",
      fields: "nextPageToken,files(id,name)", pageSize: "100", pageToken,
    });
    roots.push(...(page.files ?? []));
    if (page.nextPageToken && page.nextPageToken === pageToken) throw new Error("Diagnostic folder listing stalled.");
    pageToken = page.nextPageToken;
  } while (pageToken);
  if (roots.length > 1) throw new Error("Multiple diagnostic folders found. Reconcile them in Google Drive before retrying.");
  if (roots.length === 1) return roots[0];
  return client.json<TestFolder>("/files", { fields: "id,name" }, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "AriaScore Cloud Diagnostics", mimeType: "application/vnd.google-apps.folder", appProperties: { [marker]: "1" } }),
  });
}

let active = false;
export async function runCloudDiagnostics(): Promise<DiagnosticsResult> {
  if (active) throw new Error("Diagnostics already running.");
  active = true;
  let db: SQLite.SQLiteDatabase | undefined;
  let source: string | undefined;
  try {
    // Every run requests foreground authorization. No token is saved.
    const token = await authorizeGoogleDrive();
    const client = new GoogleDriveClient({ accessToken: async () => token });
    const about = await client.json<{ user?: { permissionId?: string; emailAddress?: string } }>("/about", { fields: "user(permissionId,emailAddress)" });
    const accountId = about.user?.permissionId;
    if (!accountId) throw new Error("Could not identify the authorized Google Drive account.");
    const root = await findTestRoot(client);
    if (!root.id) throw new Error("Diagnostic folder unavailable.");
    const scope: CloudScope = { provider: "google-drive-diagnostics", accountId, libraryId: root.id };
    // Never open the live library database or read user scores.
    db = await SQLite.openDatabaseAsync("ariascore-cloud-diagnostics.db");
    await createDriveLedger(db);
    await createRevisionStore(db);
    const provider = new GoogleDriveProvider(client, root.id, expoDriveMedia, new SQLiteDriveLedger(db, scope));
    const quota = await provider.getQuota();
    const files = { fingerprint: fingerprintFile, allocate: expoRevisionFiles.allocate, remove: expoRevisionFiles.remove };
    const blobs = new ScoreBlobService(provider, files);
    source = await expoRevisionFiles.allocate();
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([400, 500]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText("AriaScore cloud diagnostic", { x: 30, y: 430, size: 18, font });
    await FS.writeAsStringAsync(source, await pdf.saveAsBase64(), { encoding: FS.EncodingType.Base64 });
    const blob = await blobs.publish(source);
    const downloaded = await blobs.download(blob);
    await files.remove(downloaded);

    const id = randomUUID();
    const revision: CloudRevision = {
      schemaVersion: 1, entity: { kind: "score", id }, revisionId: id,
      parentRevisionIds: [], deviceId: "diagnostic-" + id,
      operation: "put", value: { title: "Synthetic diagnostic score", blob: { ...blob } },
    };
    await db.withExclusiveTransactionAsync(async (tx) => {
      await new RevisionStore(tx, scope).recordLocal(revision);
    });
    const engine = new SyncEngine(db, scope, provider, expoRevisionFiles);
    let published = 0, received = 0;
    for (let pass = 0; pass < 5; pass++) {
      const result = await engine.sync();
      published += result.pushed;
      received += result.pulled;
      if (!result.morePull && !result.morePush) break;
      if (pass === 4) throw new Error("Diagnostic synchronization exceeded its bounded batch limit.");
    }
    const store = new RevisionStore(db, scope);
    if ((await store.resolve(revision.entity)).status !== "current") throw new Error("Diagnostic revision did not converge.");
    // Read only synthetic revisions in this dedicated account/folder journal.
    const rows = await db.getAllAsync<{ payload: string }>(
      "SELECT payload FROM cloud_revisions WHERE scope=? AND entity_kind='score'",
      JSON.stringify([scope.provider, scope.accountId, scope.libraryId]),
    );
    // Verify a previously published PDF reference, not just its revision.
    // Limit the diagnostic to one additional small synthetic download.
    let previousPdfVerified = false;
    for (const row of rows) {
      const peer = decodeRevision(row.payload);
      if (peer.revisionId === id || peer.operation !== "put") continue;
      const value = peer.value;
      if (!value || typeof value !== "object" || Array.isArray(value) || !("blob" in value)) continue;
      const peerBlob = validateScoreBlob(value.blob);
      if (peerBlob.bytes > 1024 * 1024) continue;
      const peerFile = await blobs.download(peerBlob);
      await files.remove(peerFile);
      previousPdfVerified = true;
      break;
    }
    return {
      previousPdfVerified,
      account: about.user?.emailAddress ?? "Authorized Google account",
      folderId: root.id,
      quota: quota.limitBytes === undefined ? "Unavailable" : `${((quota.usedBytes ?? 0) / 1e9).toFixed(2)} / ${(quota.limitBytes / 1e9).toFixed(2)} GB`,
      published, received, verified: rows.length,
    };
  } catch (error) {
    if (error instanceof DriveHttpError) throw new Error(error.message);
    // No raw responses, credentials or session URLs in UI/logs.
    const message = error instanceof Error ? error.message : "";
    if (/https?:\/\/|Bearer |access_token|upload_id/i.test(message)) throw new Error("Cloud diagnostics failed. Check connectivity and Google authorization.");
    throw error;
  } finally {
    try { if (source) await expoRevisionFiles.remove(source); }
    finally {
      try { if (db) await db.closeAsync(); }
      finally { active = false; }
    }
  }
}
