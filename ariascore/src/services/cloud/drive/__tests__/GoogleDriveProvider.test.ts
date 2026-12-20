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

 describe("External PDF discovery",()=>{
  const pdf={id:"external",name:"Score.pdf",size:"3",parents:["root"],sha256Checksum:hash,mimeType:"application/pdf"};
  it("lists only unmanaged direct PDF children across pages",async()=>{
    const f=fixture();
    f.request.mockResolvedValueOnce(response({files:[pdf,{...pdf,id:"wrong",parents:["other"]},{...pdf,id:"managed",appProperties:{ariascoreObject:"1"}},{...pdf,id:"trashed",trashed:true}],nextPageToken:"next"})).mockResolvedValueOnce(response({files:[]}));
    expect(await f.client.listImportPdfs("root")).toEqual([{id:"external",name:"Score.pdf",sha256:hash,bytes:3}]);
    expect(f.request).toHaveBeenCalledTimes(2);
  });
  it("rejects a moved PDF before downloading",async()=>{
    const f=fixture();f.request.mockResolvedValueOnce(response({...pdf,parents:["other"]}));
    await expect(f.client.downloadImportPdf("root",{id:"external",sha256:hash,bytes:3},"temp",f.media)).rejects.toThrow("changed");
    expect(f.media.download).not.toHaveBeenCalled();
  });
  it("verifies external PDF bytes",async()=>{
    const f=fixture();f.request.mockResolvedValueOnce(response(pdf));
    await f.client.downloadImportPdf("root",{id:"external",sha256:hash,bytes:3},"temp",f.media);
    expect(f.media.download).toHaveBeenCalledWith("https://www.googleapis.com/drive/v3/files/external?alt=media","test-token","temp");
  });
  it("rejects modified bytes",async()=>{
    const f=fixture();f.request.mockResolvedValueOnce(response(pdf));(f.media.fingerprint as jest.Mock).mockResolvedValueOnce({sha256:"b".repeat(64),bytes:3});
    await expect(f.client.downloadImportPdf("root",{id:"external",sha256:hash,bytes:3},"temp",f.media)).rejects.toThrow("integrity");
  });
});

describe("Verified Inbox cleanup",()=>{
  const inbox={id:"inbox",name:"Inbox",parents:["root"],mimeType:"application/vnd.google-apps.folder",appProperties:{ariascoreInbox:"1"}};
  const pdf={id:"external",name:"Score.pdf",size:"3",parents:["inbox"],sha256Checksum:hash,mimeType:"application/pdf"};
  const expected={id:"external",sha256:hash,bytes:3};
  it("moves an unchanged Inbox PDF to Trash, not permanent deletion",async()=>{
    const f=fixture();
    f.request.mockResolvedValueOnce(response(inbox)).mockResolvedValueOnce(response(pdf,200,{"ETag":"test-etag"})).mockResolvedValueOnce(response({id:"external",trashed:true}));
    await f.client.trashImportedPdf("root","inbox",expected);
    expect(f.request.mock.calls[2][1]).toMatchObject({method:"PATCH",body:JSON.stringify({trashed:true}),headers:{"If-Match":"test-etag"}});
  });
  it("refuses to trash a PDF moved out of Inbox or modified",async()=>{
    for(const changed of [{...pdf,parents:["other"]},{...pdf,sha256Checksum:"b".repeat(64)},{...pdf,appProperties:{ariascoreObject:"1"}}]){
      const f=fixture();f.request.mockResolvedValueOnce(response(inbox)).mockResolvedValueOnce(response(changed));
      await expect(f.client.trashImportedPdf("root","inbox",expected)).rejects.toThrow("changed");
      expect(f.request).toHaveBeenCalledTimes(2);
    }
  });
  it("refuses an unmarked or moved Inbox",async()=>{
    const f=fixture();f.request.mockResolvedValueOnce(response({...inbox,parents:["other"]}));
    await expect(f.client.trashImportedPdf("root","inbox",expected)).rejects.toThrow("Inbox changed");
    expect(f.request).toHaveBeenCalledTimes(1);
  });
  it("verifies both the managed PDF and the published revision",async()=>{
    const f=fixture();const managed={...scoped,id:"blob",name:"score-"+hash+".pdf"};
    f.request.mockResolvedValueOnce(response(managed)).mockResolvedValueOnce(response({files:[scoped]}));
    await f.provider.verifyPublishedScore({objectId:"blob",sha256:hash,bytes:3},"revision-a.json",{sha256:hash,bytes:3});
    f.request.mockResolvedValueOnce(response(managed)).mockResolvedValueOnce(response({files:[]}));
    await expect(f.provider.verifyPublishedScore({objectId:"blob",sha256:hash,bytes:3},"revision-a.json",{sha256:hash,bytes:3})).rejects.toThrow("revision missing");
    f.request.mockResolvedValueOnce(response({...managed,trashed:true}));
    await expect(f.provider.verifyPublishedScore({objectId:"blob",sha256:hash,bytes:3},"revision-a.json",{sha256:hash,bytes:3})).rejects.toThrow("integrity");
  });
});
