/** Keep the preview experience; expose Drive on Android store builds only. */
export function cloudSettingsVisible(appVariant: unknown, platform: string): boolean {
  return appVariant === "preview" || (appVariant === "production" && platform === "android");
}
