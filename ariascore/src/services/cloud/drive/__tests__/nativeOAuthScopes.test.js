/** @jest-environment node */
const fs = require("node:fs");
const path = require("node:path");
const nativeAuth = fs.readFileSync(path.resolve(__dirname, "../../../../../modules/ariascore-cloud-auth/android/src/main/java/expo/modules/ariascorecloudauth/AriaScoreCloudAuthModule.kt"), "utf8");

test("diagnostic requests only drive.file for library and Inbox", () => {
  expect(nativeAuth).toContain('private val driveScope = "https://www.googleapis.com/auth/drive.file"');
  expect(nativeAuth).toContain("private val inboxScope = driveScope");
  expect(nativeAuth).not.toMatch(/Scope\("https:\/\/www\.googleapis\.com\/auth\/drive"\)/);
  expect(nativeAuth).toContain('authorize(inboxScope, promise, false)');
  expect(nativeAuth).toContain('it != driveScope');
});
