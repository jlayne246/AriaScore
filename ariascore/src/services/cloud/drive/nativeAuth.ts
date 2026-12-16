import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

type NativeAuth = { authorize(): Promise<string>; authorizeDiscovery?(): Promise<string> };
const native = Platform.OS === "android"
  ? requireOptionalNativeModule<NativeAuth>("AriaScoreCloudAuth")
  : null;

export const googleDriveAuthAvailable = (): boolean => native !== null;

export async function authorizeGoogleDrive(): Promise<string> {
  if (!native) throw new Error("Google Drive diagnostics require a new Android preview build.");
  return native.authorize();
}

export const driveDiscoveryAvailable = () => typeof native?.authorizeDiscovery === "function";
export async function authorizeDriveDiscovery(): Promise<string> {
  if (!native?.authorizeDiscovery) throw new Error("Automatic PDF discovery requires a new Android build.");
  return native.authorizeDiscovery();
}
