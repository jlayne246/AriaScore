import { defaultAnnotationPreferences, normalizeAnnotationPreferences } from "../annotationPreferences";

jest.mock("../../../../utils/database", () => ({ openDatabase: jest.fn() }));

describe("palm rejection defaults", () => {
  test("fresh installs allow finger input by default", () => {
    expect(defaultAnnotationPreferences.palmRejectionEnabled).toBe(false);
    expect(normalizeAnnotationPreferences(undefined).palmRejectionEnabled).toBe(false);
    expect(normalizeAnnotationPreferences({ version: 1 }).palmRejectionEnabled).toBe(false);
  });

  test.each([true, false])("preserves explicitly saved palm rejection: %s", enabled => {
    expect(normalizeAnnotationPreferences({ version: 1, palmRejectionEnabled: enabled }).palmRejectionEnabled).toBe(enabled);
  });
});
