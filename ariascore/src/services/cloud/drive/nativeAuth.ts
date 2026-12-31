import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

type NativeAuth = { authorize(): Promise<string>; authorizeDiscovery?(): Promise<string>; refreshDiscovery?(): Promise<string> };
const native = Platform.OS === "android"
  ? requireOptionalNativeModule<NativeAuth>("AriaScoreCloudAuth")
  : null;

export const googleDriveAuthAvailable = (): boolean => native !== null;

export async function authorizeGoogleDrive(): Promise<string> {
  if (!native) throw new Error("Google Drive diagnostics require a new Android preview build.");
  return native.authorize();
}

// Do not expose the old native discovery authorization through JavaScript.
export const driveDiscoveryAvailable = ():boolean => false;
export async function authorizeDriveDiscovery(_interactive = true): Promise<string> {
  throw new Error("Drive Inbox discovery is retired.");
}
