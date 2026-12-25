/** @jest-environment node */
const fs = require("node:fs");
const path = require("node:path");

const nativeAuth = fs.readFileSync(
  path.resolve(__dirname, "../../../../../modules/ariascore-cloud-auth/android/src/main/java/expo/modules/ariascorecloudauth/AriaScoreCloudAuthModule.kt"),
  "utf8",
);

describe("Android Google Drive OAuth scopes", () => {
  it("requests only the intended library and Inbox scope candidates", () => {
    const scopes = [...nativeAuth.matchAll(/"(https:\/\/www\.googleapis\.com\/auth\/drive[^"]*)"/g)]
      .map((match) => match[1]);
    expect(new Set(scopes)).toEqual(new Set([
      "https://www.googleapis.com/auth/drive.file",
      "https://www.googleapis.com/auth/drive",
    ]));
    expect(nativeAuth).not.toContain("https://www.googleapis.com/auth/drive.readonly");
  });

  it("keeps normal library access separate from optional Inbox discovery", () => {
    expect(nativeAuth).toMatch(/private val driveScope = "https:\/\/www\.googleapis\.com\/auth\/drive\.file"/);
    expect(nativeAuth).toMatch(/private val inboxScope = "https:\/\/www\.googleapis\.com\/auth\/drive"/);
    expect(nativeAuth).toContain('AsyncFunction("authorize") { promise: Promise -> authorize(driveScope, promise) }');
    expect(nativeAuth).toContain('AsyncFunction("authorizeDiscovery") { promise: Promise -> authorize(inboxScope, promise) }');
    expect(nativeAuth).toContain('AsyncFunction("refreshDiscovery") { promise: Promise -> authorize(inboxScope, promise, false) }');
  });
});
