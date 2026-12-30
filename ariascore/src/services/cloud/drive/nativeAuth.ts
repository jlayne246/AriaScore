import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

type NativeAuth = {
  isConfigured?(): boolean;
  authorize(): Promise<string>;
  authorizeDiscovery?(): Promise<string>;
  refreshDiscovery?(): Promise<string>;
};
const native = Platform.OS === "android" || Platform.OS === "ios"
  ? requireOptionalNativeModule<NativeAuth>("AriaScoreCloudAuth")
  : null;

export const googleDriveAuthAvailable = (): boolean =>
  native !== null && (Platform.OS !== "ios" || native.isConfigured?.() === true);

export const googleDriveUnavailableMessage = (): string =>
  Platform.OS === "ios"
    ? "Google Drive authorization is not configured for this iOS build."
    : Platform.OS === "android"
      ? "Requires a new Android preview build."
      : "Google Drive authorization is unavailable on this platform.";

export async function authorizeGoogleDrive(): Promise<string> {
  if (!native || !googleDriveAuthAvailable()) throw new Error(googleDriveUnavailableMessage());
  return native.authorize();
}

export const driveDiscoveryAvailable = () =>
  googleDriveAuthAvailable() && typeof native?.authorizeDiscovery === "function";

export async function authorizeDriveDiscovery(interactive = true): Promise<string> {
  if (!native?.authorizeDiscovery || !googleDriveAuthAvailable()) {
    throw new Error(googleDriveUnavailableMessage());
  }
  if (!interactive) {
    if (!native.refreshDiscovery) throw new Error("Discovery authorization needs a native update.");
    return native.refreshDiscovery();
  }
  return native.authorizeDiscovery();
}
