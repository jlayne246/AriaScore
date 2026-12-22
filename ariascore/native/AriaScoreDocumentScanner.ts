import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
export type DocumentScannerMode = "base" | "filters" | "full";
export const DEFAULT_DOCUMENT_SCANNER_MODE: DocumentScannerMode = "base";
type NativeScanner = {
  scan(pageLimit: number, byteLimit: number): Promise<string[] | null>;
  scanWithMode?(pageLimit: number, byteLimit: number, mode: DocumentScannerMode): Promise<string[] | null>;
  cancelOpening(): Promise<boolean>;
};
const scanner = (Platform.OS === "android" || Platform.OS === "ios") ? requireOptionalNativeModule<NativeScanner>("AriaScoreDocumentScanner") : null;
export const isDocumentScannerAvailable = scanner !== null;
export async function scanDocuments(pageLimit: number, byteLimit: number, mode: DocumentScannerMode = DEFAULT_DOCUMENT_SCANNER_MODE): Promise<string[] | null> {
  if (!scanner) throw new Error("Document scanning is not supported on this device or build.");
  if (Platform.OS === "android" && scanner.scanWithMode) return scanner.scanWithMode(pageLimit, byteLimit, mode);
  return scanner.scan(pageLimit, byteLimit);
}
export async function cancelDocumentScannerOpening() {
  return scanner ? scanner.cancelOpening() : false;
}
