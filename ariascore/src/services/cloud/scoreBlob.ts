import type { CloudStorageProvider } from "./types";

export interface ScoreBlob {
  readonly objectId: string;
  readonly sha256: string;
  readonly bytes: number;
}

export interface ScoreBlobFiles {
  fingerprint(uri: string): Promise<{ sha256: string; bytes: number }>;
  allocate(): Promise<string>;
  remove(uri: string): Promise<void>;
}

function validateFingerprint(value: { sha256: string; bytes: number }): void {
  if (!/^[a-f0-9]{64}$/.test(value.sha256) || !Number.isSafeInteger(value.bytes) || value.bytes <= 0) {
    throw new Error("Invalid score content fingerprint");
  }
}

export function validateScoreBlob(value: unknown): ScoreBlob {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Invalid score blob");
  const blob = value as ScoreBlob;
  if (typeof blob.objectId !== "string" || !blob.objectId || blob.objectId.length > 256 ||
      typeof blob.sha256 !== "string") throw new Error("Invalid score blob reference");
  validateFingerprint(blob);
  return { objectId: blob.objectId, sha256: blob.sha256, bytes: blob.bytes };
}

/** Publish bytes before publishing a score revision referencing them. */
export class ScoreBlobService {
  constructor(private readonly provider: CloudStorageProvider, private readonly files: ScoreBlobFiles) {}
  async publish(uri: string): Promise<ScoreBlob> {
    const before = await this.files.fingerprint(uri);
    validateFingerprint(before);
    const object = await this.provider.createImmutableObject("score-" + before.sha256 + ".pdf", uri, "application/pdf");
    const after = await this.files.fingerprint(uri);
    if (before.sha256 !== after.sha256 || before.bytes !== after.bytes ||
        (object.sizeBytes !== undefined && object.sizeBytes !== before.bytes)) {
      throw new Error("Score changed during upload");
    }
    return validateScoreBlob({ objectId: object.id, ...before });
  }

  /** Caller owns a successful temporary download and must promote or remove it. */
  async download(blob: ScoreBlob): Promise<string> {
    const expected = validateScoreBlob(blob);
    const temp = await this.files.allocate();
    try {
      await this.provider.downloadObject(expected.objectId, temp);
      const actual = await this.files.fingerprint(temp);
      if (actual.sha256 !== expected.sha256 || actual.bytes !== expected.bytes) throw new Error("Score content verification failed");
      return temp;
    } catch (error) {
      await this.files.remove(temp);
      throw error;
    }
  }
}
