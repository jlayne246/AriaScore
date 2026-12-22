import { cloudSettingsVisible } from "../featureAvailability";

describe("cloud settings availability", () => {
  it("exposes cloud settings on the Android Play beta and preview", () => {
    expect(cloudSettingsVisible("production", "android")).toBe(true);
    expect(cloudSettingsVisible("preview", "android")).toBe(true);
  });

  it("preserves preview diagnostics and does not expose unsupported store platforms", () => {
    expect(cloudSettingsVisible("preview", "ios")).toBe(true);
    expect(cloudSettingsVisible("production", "ios")).toBe(false);
    expect(cloudSettingsVisible("development", "android")).toBe(false);
    expect(cloudSettingsVisible("diagnostic", "android")).toBe(false);
    expect(cloudSettingsVisible(undefined, "android")).toBe(false);
  });
});
