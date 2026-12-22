import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
type NativeScanner = {
  scan(pageLimit: number, byteLimit: number): Promise<string[] | null>;
  cancelOpening(): Promise<boolean>;
};
const scanner = (Platform.OS === "android" || Platform.OS === "ios") ? requireOptionalNativeModule<NativeScanner>("AriaScoreDocumentScanner") : null;
export const isDocumentScannerAvailable = scanner !== null;
export async function scanDocuments(pageLimit: number, byteLimit: number): Promise<string[] | null> {
  if (!scanner) throw new Error("Document scanning is not supported on this device or build.");
  return scanner.scan(pageLimit, byteLimit);
}
export async function cancelDocumentScannerOpening() {
  return scanner ? scanner.cancelOpening() : false;
}
