import type { ChangePage, CloudQuota, CloudStorageProvider, ObjectPage, RemoteChange, RemoteObject } from "../types";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FILE_FIELDS = "id,name,size,parents,trashed,sha256Checksum,appProperties,mimeType";
const FOLDER = "application/vnd.google-apps.folder";

type DriveFile = {
  id: string; name: string; size?: string; parents?: string[]; trashed?: boolean;
  sha256Checksum?: string; mimeType?: string; appProperties?: Record<string, string>;
};
type DriveList = { files?: DriveFile[]; nextPageToken?: string };
type DriveChange = { fileId: string; removed?: boolean; file?: DriveFile };
export interface DriveCredentials {
  /** Must return a fresh token for the SAME connected account; no logging or persistence here. */
  accessToken(): Promise<string>;
}
export interface DriveMedia {
  /** Compute SHA-256 over original bytes, not base64 text. */
  fingerprint(uri: string): Promise<{ sha256: string; bytes: number }>;
  /** Upload raw bytes to the verified resumable Google URL. */
  put(uri: string, sessionUrl: string, mimeType: string): Promise<void>;
  download(url: string, token: string, destinationUri: string): Promise<void>;
}
export interface DriveIdLedger {
  /** Atomically persist and return one generated ID per account/library/key.
   * Reject divergent fingerprints. Must survive restarts and account switches. */
  reserve(key: string, sha256: string, generate: () => Promise<string>): Promise<string>;
  /** Track observed scoped objects, for interpreting removals. */
  observe(objectId: string): Promise<void>;
  knows(objectId: string): Promise<boolean>;
}

export class DriveHttpError extends Error {
  constructor(readonly status: number, readonly reason: string | undefined, readonly retryAfter: string | null) {
    super("Google Drive request failed (" + status + (reason ? ": " + reason : "") + ")");
  }
}
function query(params: Record<string, string | undefined>): string {
  return Object.entries(params).filter(([, value]) => value !== undefined)
    .map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value!)).join("&");
}
function literal(value: string): string {
  return "'" + value.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
}
function object(file: DriveFile): RemoteObject {
  if (!file.id || !file.name) throw new Error("Invalid Drive file metadata");
  const size = file.size === undefined ? undefined : Number(file.size);
  if (size !== undefined && (!Number.isSafeInteger(size) || size < 0)) throw new Error("Invalid Drive file size");
  return { id: file.id, name: file.name, sizeBytes: size };
}
function verifiedSession(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== "www.googleapis.com" ||
      !parsed.pathname.startsWith("/upload/drive/v3/") || parsed.username || parsed.password) {
    throw new Error("Unexpected Drive resumable upload URL");
  }
  return url;
}

export class GoogleDriveClient {
  constructor(private readonly credentials: DriveCredentials, private readonly request: typeof fetch = fetch) {}

  async token(): Promise<string> {
    const token = await this.credentials.accessToken();
    if (!token) throw new Error("Google Drive authorization required");
    return token;
  }
  async response(url: string, init: RequestInit = {}): Promise<Response> {
    const response = await this.request(url, {
      ...init, redirect: "error",
      headers: { ...init.headers, Authorization: "Bearer " + await this.token() },
    });
    if (!response.ok) {
      let reason: string | undefined;
      try {
        const data = await response.json() as { error?: { errors?: { reason?: string }[] } };
        reason = data.error?.errors?.[0]?.reason;
        if (reason && !/^[A-Za-z0-9_]{1,80}$/.test(reason)) reason = undefined;
      } catch { /* Do not include provider response bodies or tokens in errors. */ }
      throw new DriveHttpError(response.status, reason, response.headers.get("Retry-After"));
    }
    return response;
  }
  async json<T>(path: string, params: Record<string, string | undefined> = {}, init?: RequestInit): Promise<T> {
    return await (await this.response(API + path + "?" + query(params), init)).json() as T;
  }

  /** Return all matching roots, never silently choose between duplicates. */
  async findLibraryRoots(): Promise<RemoteObject[]> {
    const results: RemoteObject[] = [];
    let token: string | undefined;
    do {
      const page: DriveList = await this.json("/files", {
        q: "trashed = false and mimeType = " + literal(FOLDER) +
          " and appProperties has { key='ariascoreRoot' and value='1' }",
        fields: "nextPageToken,files(" + FILE_FIELDS + ")", pageSize: "100", pageToken: token,
      });
      results.push(...(page.files ?? []).map(object));
      if (page.nextPageToken && page.nextPageToken === token) throw new Error("Drive listing stalled");
      token = page.nextPageToken;
    } while (token);
    return results;
  }

  /** Create the dedicated inbox using the app's drive.file grant. Never pick
   * an arbitrary same-name folder or create duplicates on ordinary retries. */
  async ensureImportInbox(rootId:string):Promise<string>{
    const list=async()=>{
      const found:DriveFile[]=[];
      let pageToken:string|undefined;
      do{
        const page:DriveList=await this.json("/files",{
          q:literal(rootId)+" in parents and trashed = false and mimeType = "+literal(FOLDER)+" and appProperties has { key='ariascoreInbox' and value='1' }",
          fields:"nextPageToken,files("+FILE_FIELDS+")",pageSize:"100",pageToken,
        });
        found.push(...(page.files??[]).filter(f=>f.parents?.includes(rootId)&&!f.trashed&&f.mimeType===FOLDER&&f.appProperties?.ariascoreInbox==="1"));
        if(page.nextPageToken&&page.nextPageToken===pageToken)throw Error("Drive inbox listing stalled");
        pageToken=page.nextPageToken;
      }while(pageToken);
      return found;
    };
    let folders=await list();
    if(!folders.length){
      await this.json<DriveFile>("/files",{fields:FILE_FIELDS},{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name:"Inbox",mimeType:FOLDER,parents:[rootId],appProperties:{ariascoreInbox:"1"}}),
      });
      folders=await list();
    }
    if(folders.length!==1||!folders[0].id)throw Error("AriaScore Inbox missing or duplicated; review the Drive folder.");
    return folders[0].id;
  }

  /** Read only direct, unmanaged PDF children of the designated inbox. */
  async listImportPdfs(rootId:string):Promise<{id:string;name:string;sha256:string;bytes:number}[]> {
    const results:{id:string;name:string;sha256:string;bytes:number}[]=[];
    let pageToken:string|undefined;
    do {
      const page:DriveList=await this.json("/files",{
        q:literal(rootId)+" in parents and trashed = false and mimeType = 'application/pdf'",
        fields:"nextPageToken,files("+FILE_FIELDS+")",pageSize:"100",pageToken,
      });
      for(const f of page.files??[]){
        const sha256=f.sha256Checksum?.toLowerCase()??"",bytes=Number(f.size);
        if(f.parents?.includes(rootId)&&!f.trashed&&f.mimeType==="application/pdf"&&f.appProperties?.ariascoreObject!=="1"&&/^[a-f0-9]{64}$/.test(sha256)&&Number.isSafeInteger(bytes)&&bytes>0)
          results.push({id:f.id,name:f.name,sha256,bytes});
      }
      if(page.nextPageToken&&page.nextPageToken===pageToken)throw Error("Drive listing stalled");
      pageToken=page.nextPageToken;
    }while(pageToken);
    return results;
  }
  async downloadImportPdf(rootId:string,file:{id:string;sha256:string;bytes:number},destination:string,media:DriveMedia):Promise<void>{
    const f=await this.json<DriveFile>("/files/"+encodeURIComponent(file.id),{fields:FILE_FIELDS});
    if(!f.parents?.includes(rootId)||f.trashed||f.mimeType!=="application/pdf"||f.appProperties?.ariascoreObject==="1"||f.sha256Checksum?.toLowerCase()!==file.sha256||Number(f.size)!==file.bytes)throw Error("Import PDF changed");
    await media.download(API+"/files/"+encodeURIComponent(file.id)+"?alt=media",await this.token(),destination);
    const actual=await media.fingerprint(destination);
    if(actual.sha256!==file.sha256||actual.bytes!==file.bytes)throw Error("Import PDF integrity check failed");
  }

  /** Trash only an unchanged unmanaged PDF in the designated Inbox.
   * The caller must first verify the live managed PDF and published revision. */
  async trashImportedPdf(rootId:string,inboxId:string,file:{id:string;sha256:string;bytes:number}):Promise<void>{
    const inbox=await this.json<DriveFile>("/files/"+encodeURIComponent(inboxId),{fields:FILE_FIELDS});
    if(inbox.trashed||inbox.mimeType!==FOLDER||!inbox.parents?.includes(rootId)||inbox.appProperties?.ariascoreInbox!=="1")throw Error("Inbox changed; original retained.");
    const path="/files/"+encodeURIComponent(file.id);
    const result=await this.response(API+path+"?"+query({fields:FILE_FIELDS}));
    const f=await result.json() as DriveFile;
    if(f.trashed)return;
    if(f.id!==file.id||f.parents?.length!==1||f.parents[0]!==inboxId||f.mimeType!=="application/pdf"||f.appProperties?.ariascoreObject==="1"||f.sha256Checksum?.toLowerCase()!==file.sha256||Number(f.size)!==file.bytes)throw Error("Inbox PDF changed; original retained.");
    const etag=result.headers.get("ETag");
    const updated=await this.json<DriveFile>(path,{fields:"id,trashed"},{
      method:"PATCH",headers:{"Content-Type":"application/json",...(etag?{"If-Match":etag}:{})},body:JSON.stringify({trashed:true}),
    });
    if(updated.id!==file.id||updated.trashed!==true)throw Error("Inbox cleanup not confirmed; retry.");
  }

  /** Root creation is explicit. Concurrent first-connect may create duplicate roots;
   * re-list and require selection/reconciliation before enabling sync. */
  async createLibraryRoot(): Promise<RemoteObject> {
    const root = await this.json<DriveFile>("/files", { fields: FILE_FIELDS }, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "AriaScore", mimeType: FOLDER, appProperties: { ariascoreRoot: "1" } }),
    });
    return object(root);
  }
}

export class GoogleDriveProvider implements CloudStorageProvider {
  constructor(
    private readonly client: GoogleDriveClient,
    private readonly rootId: string,
    private readonly media: DriveMedia,
    private readonly ledger: DriveIdLedger,
  ) {
    if (!rootId) throw new Error("Select an AriaScore library first");
  }

  private inRoot(file: DriveFile): boolean {
    return !file.trashed && file.parents?.includes(this.rootId) === true &&
      file.appProperties?.ariascoreObject === "1";
  }

  async getQuota(): Promise<CloudQuota> {
    const result = await this.client.json<{ storageQuota?: { usage?: string; limit?: string } }>("/about", { fields: "storageQuota" });
    const number = (value?: string) => value !== undefined && Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : undefined;
    return { usedBytes: number(result.storageQuota?.usage), limitBytes: number(result.storageQuota?.limit) };
  }

  async getStartCursor(): Promise<string> {
    const data = await this.client.json<{ startPageToken?: string }>("/changes/startPageToken");
    if (!data.startPageToken) throw new Error("Missing Drive changes cursor");
    return data.startPageToken;
  }

  async listObjects(pageToken?: string): Promise<ObjectPage> {
    const page = await this.client.json<DriveList>("/files", {
      q: literal(this.rootId) + " in parents and trashed = false and appProperties has { key='ariascoreObject' and value='1' }",
      fields: "nextPageToken,files(" + FILE_FIELDS + ")", pageSize: "100", pageToken,
    });
    const objects = (page.files ?? []).filter((file) => this.inRoot(file)).map(object);
    for (const item of objects) await this.ledger.observe(item.id);
    return { objects, nextPageToken: page.nextPageToken };
  }

  async listChanges(cursor: string): Promise<ChangePage> {
    const data = await this.client.json<{ changes?: DriveChange[]; nextPageToken?: string; newStartPageToken?: string }>("/changes", {
      pageToken: cursor, pageSize: "100", spaces: "drive",
      fields: "nextPageToken,newStartPageToken,changes(fileId,removed,file(" + FILE_FIELDS + "))",
    });
    const changes: RemoteChange[] = [];
    for (const change of data.changes ?? []) {
      if (!change.removed && change.file && this.inRoot(change.file)) {
        const item = object(change.file);
        await this.ledger.observe(item.id);
        changes.push({ type: "upsert", object: item });
      } else if (await this.ledger.knows(change.fileId)) {
        changes.push({ type: "removed", id: change.fileId });
      }
    }
    const nextCursor = data.nextPageToken ?? data.newStartPageToken;
    if (!nextCursor) throw new Error("Missing Drive changes checkpoint");
    return { changes, nextCursor, hasMore: !!data.nextPageToken };
  }

  private async metadata(id: string): Promise<DriveFile | null> {
    try { return await this.client.json<DriveFile>("/files/" + encodeURIComponent(id), { fields: FILE_FIELDS }); }
    catch (error) { if (error instanceof DriveHttpError && error.status === 404) return null; throw error; }
  }

  private verify(file: DriveFile, name: string, hash: string, bytes: number): RemoteObject {
    if (!this.inRoot(file) || file.name !== name || file.sha256Checksum?.toLowerCase() !== hash ||
        file.appProperties?.sha256 !== hash || Number(file.size) !== bytes) {
      throw new Error("Drive immutable object integrity mismatch");
    }
    return object(file);
  }

  async createImmutableObject(logicalKey: string, sourceUri: string, mimeType: string): Promise<RemoteObject> {
    if (!/^[A-Za-z0-9_.-]{1,150}$/.test(logicalKey)) throw new Error("Invalid cloud object name");
    const { sha256, bytes } = await this.media.fingerprint(sourceUri);
    if (!/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(bytes) || bytes < 0) throw new Error("Invalid file fingerprint");
    const id = await this.ledger.reserve(logicalKey, sha256, async () => {
      const result = await this.client.json<{ ids?: string[] }>("/files/generateIds", { count: "1", space: "drive" });
      if (!result.ids?.[0]) throw new Error("Missing generated Drive file ID");
      return result.ids[0];
    });
    const existing = await this.metadata(id);
    if (existing) {
      const result = this.verify(existing, logicalKey, sha256, bytes);
      await this.ledger.observe(id);
      return result;
    }
    // Pre-generated ID is durable before sending bytes. An ambiguous result
    // is recovered on retry by GET of that ID, not by creating another file.
    try {
      const response = await this.client.response(UPLOAD + "/files?" + query({ uploadType: "resumable", fields: FILE_FIELDS }), {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mimeType, "X-Upload-Content-Length": String(bytes) },
        body: JSON.stringify({ id, name: logicalKey, parents: [this.rootId], appProperties: { ariascoreObject: "1", sha256 } }),
      });
      const session = response.headers.get("Location");
      if (!session) throw new Error("Missing Drive upload session");
      await this.media.put(sourceUri, verifiedSession(session), mimeType);
    } catch (error) {
      // A concurrent request or lost final response may have completed.
      const recovered = await this.metadata(id);
      if (!recovered) throw error;
      const result = this.verify(recovered, logicalKey, sha256, bytes);
      await this.ledger.observe(id);
      return result;
    }
    const uploaded = await this.metadata(id);
    if (!uploaded) throw new Error("Drive upload not yet visible; retry");
    const result = this.verify(uploaded, logicalKey, sha256, bytes);
    await this.ledger.observe(id);
    return result;
  }

  /** Recheck the actual managed PDF and revision on Drive, not cached journal
   * entries alone. Both must still exist with the exact expected checksums. */
  async verifyPublishedScore(blob:{objectId:string;sha256:string;bytes:number},revisionName:string,revisionFingerprint:{sha256:string;bytes:number}):Promise<void>{
    const pdf=await this.metadata(blob.objectId);
    if(!pdf)throw Error("Managed PDF missing; Inbox original retained.");
    this.verify(pdf,"score-"+blob.sha256+".pdf",blob.sha256,blob.bytes);
    let pageToken:string|undefined;
    do{
      const page:DriveList=await this.client.json("/files",{
        q:literal(this.rootId)+" in parents and trashed = false and name = "+literal(revisionName)+" and appProperties has { key='ariascoreObject' and value='1' }",
        fields:"nextPageToken,files("+FILE_FIELDS+")",pageSize:"100",pageToken,
      });
      for(const candidate of page.files??[]){
        if(!this.inRoot(candidate)||candidate.name!==revisionName)continue;
        try{this.verify(candidate,revisionName,revisionFingerprint.sha256,revisionFingerprint.bytes);return;}catch{/* Keep looking for an exact verified revision. */}
      }
      if(page.nextPageToken&&page.nextPageToken===pageToken)throw Error("Drive revision listing stalled");
      pageToken=page.nextPageToken;
    }while(pageToken);
    throw Error("Published score revision missing or invalid; Inbox original retained.");
  }

  async downloadObject(objectId: string, temporaryDestinationUri: string): Promise<void> {
    const metadata = await this.metadata(objectId);
    if (!metadata || !this.inRoot(metadata) || !metadata.sha256Checksum) throw new Error("Drive object unavailable or outside library");
    await this.media.download(API + "/files/" + encodeURIComponent(objectId) + "?alt=media", await this.client.token(), temporaryDestinationUri);
    const actual = await this.media.fingerprint(temporaryDestinationUri);
    if (actual.sha256 !== metadata.sha256Checksum.toLowerCase() || actual.bytes !== Number(metadata.size)) {
      throw new Error("Downloaded Drive object failed integrity check");
    }
    await this.ledger.observe(objectId);
  }
}
