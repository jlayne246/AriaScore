/** Provider-neutral, versioned protocol. No local database IDs or file URIs. */
export type JsonValue =
  | null | boolean | number | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export const CLOUD_PROTOCOL_VERSION = 1 as const;

export type CloudEntityKind =
  | "score" | "metadata" | "label" | "score-label"
  | "setlist" | "setlist-folder" | "setlist-folder-membership"
  | "setlist-entry" | "bookmark" | "annotation" | "annotation-layer"
  | "annotation-layer-order" | "reader-progress" | "setlist-progress"
  | "practice-record" | "annotation-document" | "score-bookmarks" | "score-labels";

export interface EntityKey {
  readonly kind: CloudEntityKind;
  readonly id: string;
}

interface RevisionBase {
  readonly schemaVersion: typeof CLOUD_PROTOCOL_VERSION;
  readonly entity: EntityKey;
  readonly revisionId: string;
  readonly parentRevisionIds: readonly string[];
  readonly deviceId: string;
}

/** A deletion is an explicit revision, never inferred from missing remote files. */
export type CloudRevision = RevisionBase & (
  | { readonly operation: "put"; readonly value: JsonValue }
  | { readonly operation: "delete" }
);

export interface CloudQuota {
  readonly usedBytes?: number;
  readonly limitBytes?: number;
}

/** IDs and cursors are opaque and scoped to a connected account/library. */
export interface RemoteObject {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes?: number;
}

export type RemoteChange =
  | { readonly type: "upsert"; readonly object: RemoteObject }
  | { readonly type: "removed"; readonly id: string };

export interface ChangePage {
  readonly changes: readonly RemoteChange[];
  /** Durable checkpoint only after all changes in the page are persisted. */
  readonly nextCursor: string;
  readonly hasMore: boolean;
}

/**
 * Transport contract only. An implementation must be scoped to one selected
 * account/library, support retry-safe immutable writes (or detect duplicates),
 * and never infer deletion of an entity from a removed transport object.
 * Authentication and streaming file I/O are separate concerns.
 */
export interface ObjectPage {
  readonly objects: readonly RemoteObject[];
  readonly nextPageToken?: string;
}

export interface CloudStorageProvider {
  getQuota(): Promise<CloudQuota>;
  getStartCursor(): Promise<string>;
  /** Enumerate the selected library; capture a changes cursor before starting. */
  listObjects(pageToken?: string): Promise<ObjectPage>;
  listChanges(cursor: string): Promise<ChangePage>;
  createImmutableObject(
    logicalKey: string,
    sourceUri: string,
    mimeType: string,
  ): Promise<RemoteObject>;
  downloadObject(objectId: string, temporaryDestinationUri: string): Promise<void>;
}
