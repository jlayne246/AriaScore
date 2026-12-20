import type { CloudStorageProvider, RemoteObject, RemoteChange, ChangePage, CloudQuota, ObjectPage } from "../types";

/** Shared simulated cloud account. No production filesystem or credentials. */
export class MemoryCloudLibrary {
  readonly objects = new Map<string, { object: RemoteObject; bytes: Uint8Array; mimeType: string }>();
  readonly changes: RemoteChange[] = [];
  constructor(readonly limitBytes = 1024 * 1024) {}
}

export class MemoryCloudProvider implements CloudStorageProvider {
  online = true;
  constructor(
    private readonly library: MemoryCloudLibrary,
    private readonly files: Map<string, Uint8Array>,
    private readonly pageSize = 2,
  ) {
    if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error("Invalid page size");
  }

  private requireOnline(): void {
    if (!this.online) throw new Error("Offline");
  }

  async getQuota(): Promise<CloudQuota> {
    this.requireOnline();
    return {
      usedBytes: [...this.library.objects.values()].reduce((sum, item) => sum + item.bytes.length, 0),
      limitBytes: this.library.limitBytes,
    };
  }

  async getStartCursor(): Promise<string> {
    this.requireOnline();
    return String(this.library.changes.length);
  }

  async listObjects(pageToken?: string): Promise<ObjectPage> {
    this.requireOnline();
    const start = pageToken === undefined ? 0 : Number(pageToken);
    if (!Number.isSafeInteger(start) || start < 0) throw new Error("Invalid page token");
    const objects = [...this.library.objects.values()].map((item) => item.object);
    const next = start + this.pageSize;
    return { objects: objects.slice(start, next), nextPageToken: next < objects.length ? String(next) : undefined };
  }

  async listChanges(cursor: string): Promise<ChangePage> {
    this.requireOnline();
    if (!/^(0|[1-9][0-9]*)$/.test(cursor)) throw new Error("Invalid cursor");
    const start = Number(cursor);
    if (!Number.isSafeInteger(start) || start > this.library.changes.length) throw new Error("Invalid cursor");
    const changes = this.library.changes.slice(start, start + this.pageSize);
    const next = start + changes.length;
    return { changes, nextCursor: String(next), hasMore: next < this.library.changes.length };
  }

  async createImmutableObject(logicalKey: string, sourceUri: string, mimeType: string): Promise<RemoteObject> {
    this.requireOnline();
    const bytes = this.files.get(sourceUri);
    if (!bytes) throw new Error("Missing local file");
    const existing = this.library.objects.get(logicalKey);
    if (existing) {
      if (existing.mimeType !== mimeType || existing.bytes.length !== bytes.length ||
          !existing.bytes.every((byte, index) => byte === bytes[index])) {
        throw new Error("Immutable object collision");
      }
      return existing.object;
    }
    // No await between quota check and publication, so simulated concurrent
    // callers cannot both reserve the same capacity.
    const used = [...this.library.objects.values()].reduce((sum, item) => sum + item.bytes.length, 0);
    if (used + bytes.length > this.library.limitBytes) throw new Error("Cloud storage full");
    const object: RemoteObject = { id: logicalKey, name: logicalKey, sizeBytes: bytes.length };
    this.library.objects.set(logicalKey, { object, bytes: bytes.slice(), mimeType });
    this.library.changes.push({ type: "upsert", object });
    return object;
  }

  async downloadObject(objectId: string, temporaryDestinationUri: string): Promise<void> {
    this.requireOnline();
    const item = this.library.objects.get(objectId);
    if (!item) throw new Error("Remote object unavailable");
    this.files.set(temporaryDestinationUri, item.bytes.slice());
  }
}
