import { createHash } from "node:crypto";
import { ScoreBlobService, validateScoreBlob } from "../scoreBlob";
import { MemoryCloudLibrary, MemoryCloudProvider } from "../testing/MemoryCloudProvider";

function device(cloud: MemoryCloudLibrary) {
  const files = new Map<string, Uint8Array>();
  let sequence = 0;
  const provider = new MemoryCloudProvider(cloud, files);
  const service = new ScoreBlobService(provider, {
    async fingerprint(uri) {
      const bytes = files.get(uri);
      if (!bytes) throw new Error("Missing file");
      return { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
    },
    async allocate() { return "temp-" + ++sequence; },
    async remove(uri) { files.delete(uri); },
  });
  return { files, provider, service };
}
describe("content-addressed score transfer", () => {
  it("publishes original bytes once and downloads on another device", async () => {
    const cloud = new MemoryCloudLibrary();
    const a = device(cloud);
    const b = device(cloud);
    a.files.set("local", new Uint8Array([37, 80, 68, 70, 45]));
    const blob = await a.service.publish("local");
    expect(await a.service.publish("local")).toEqual(blob);
    expect(cloud.objects.size).toBe(1);
    const temp = await b.service.download(blob);
    expect(b.files.get(temp)).toEqual(a.files.get("local"));
  });
  it("removes corrupt temporary downloads", async () => {
    const cloud = new MemoryCloudLibrary();
    const a = device(cloud);
    const b = device(cloud);
    a.files.set("local", new Uint8Array([1, 2, 3]));
    const blob = await a.service.publish("local");
    await expect(b.service.download({ ...blob, sha256: "0".repeat(64) })).rejects.toThrow("verification");
    expect(b.files.size).toBe(0);
  });
  it("rejects malformed references and preserves local data when offline", async () => {
    const a = device(new MemoryCloudLibrary());
    a.files.set("local", new Uint8Array([1, 2, 3]));
    a.provider.online = false;
    await expect(a.service.publish("local")).rejects.toThrow("Offline");
    expect(a.files.get("local")).toEqual(new Uint8Array([1, 2, 3]));
    expect(() => validateScoreBlob({ objectId: "x", sha256: "invalid", bytes: 1 })).toThrow();
  });
});
