import { GoogleDriveClient, GoogleDriveProvider, type DriveIdLedger, type DriveMedia } from "../GoogleDriveProvider";

const hash = "a".repeat(64);
const scoped = { id: "id-a", name: "revision-a.json", size: "3", parents: ["root"], sha256Checksum: hash,
  appProperties: { ariascoreObject: "1", sha256: hash } };
function response(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => data,
    headers: { get: (key: string) => headers[key] ?? null } } as unknown as Response;
}
function fixture() {
  const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
  const seen = new Set<string>();
  const ids = new Map<string, string>();
  const ledger: DriveIdLedger = {
    reserve: async (key, _hash, generate) => {
      if (!ids.has(key)) ids.set(key, await generate());
      return ids.get(key)!;
    },
    observe: async (id) => { seen.add(id); },
    knows: async (id) => seen.has(id),
  };
  const media: DriveMedia = {
    fingerprint: jest.fn(async () => ({ sha256: hash, bytes: 3 })),
    put: jest.fn(async () => {}),
    download: jest.fn(async () => {}),
  };
  const client = new GoogleDriveClient({ accessToken: async () => "test-token" }, request);
  return { request, ledger, media, client, provider: new GoogleDriveProvider(client, "root", media, ledger) };
}

describe("Google Drive REST transport", () => {
  it("uses a pre-generated ID and verifies the finished upload", async () => {
    const f = fixture();
    f.request.mockResolvedValueOnce(response({ ids: ["id-a"] }))
      .mockResolvedValueOnce(response({}, 404))
      .mockResolvedValueOnce(response({}, 200, { Location: "https://www.googleapis.com/upload/drive/v3/files?upload_id=abc" }))
      .mockResolvedValueOnce(response(scoped));
    expect(await f.provider.createImmutableObject("revision-a.json", "local", "application/json")).toEqual({ id: "id-a", name: "revision-a.json", sizeBytes: 3 });
    expect(f.media.put).toHaveBeenCalledTimes(1);
    expect(JSON.parse(f.request.mock.calls[2][1]!.body as string)).toMatchObject({ id: "id-a", parents: ["root"] });
    f.request.mockResolvedValueOnce(response(scoped));
    await f.provider.createImmutableObject("revision-a.json", "local", "application/json");
    expect(f.media.put).toHaveBeenCalledTimes(1);
  });
  it("rejects a divergent remote object instead of overwriting it", async () => {
    const f = fixture();
    f.request.mockResolvedValueOnce(response({ ids: ["id-a"] }))
      .mockResolvedValueOnce(response({ ...scoped, sha256Checksum: "b".repeat(64) }));
    await expect(f.provider.createImmutableObject("revision-a.json", "local", "application/json")).rejects.toThrow("integrity");
    expect(f.media.put).not.toHaveBeenCalled();
  });
  it("filters changes and only records removals of known scoped objects", async () => {
    const f = fixture();
    f.request.mockResolvedValueOnce(response({ files: [scoped, { ...scoped, id: "other", parents: ["other-root"] }] }));
    expect((await f.provider.listObjects()).objects).toHaveLength(1);
    f.request.mockResolvedValueOnce(response({ newStartPageToken: "next", changes: [
      { fileId: "other", removed: true }, { fileId: "id-a", removed: true },
    ] }));
    expect(await f.provider.listChanges("old")).toEqual({ changes: [{ type: "removed", id: "id-a" }], nextCursor: "next", hasMore: false });
  });
  it("verifies downloaded bytes and refuses files outside the root", async () => {
    const f = fixture();
    f.request.mockResolvedValueOnce(response({ ...scoped, parents: ["other"] }));
    await expect(f.provider.downloadObject("id-a", "temp")).rejects.toThrow("outside library");
    expect(f.media.download).not.toHaveBeenCalled();
    f.request.mockResolvedValueOnce(response(scoped));
    await f.provider.downloadObject("id-a", "temp");
    expect(f.media.download).toHaveBeenCalledWith("https://www.googleapis.com/drive/v3/files/id-a?alt=media", "test-token", "temp");
  });
  it("rejects non-Google upload session URLs", async () => {
    const f = fixture();
    f.request.mockResolvedValueOnce(response({ ids: ["id-a"] }))
      .mockResolvedValueOnce(response({}, 404))
      .mockResolvedValueOnce(response({}, 200, { Location: "https://example.com/upload/drive/v3/files" }))
      .mockResolvedValueOnce(response({}, 404));
    await expect(f.provider.createImmutableObject("revision-a.json", "local", "application/json")).rejects.toThrow("Unexpected");
    expect(f.media.put).not.toHaveBeenCalled();
  });
});
