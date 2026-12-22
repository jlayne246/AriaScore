import { AppAlert } from "../../utils/appAlert";
import React, { useState } from "react";
import { ActivityIndicator, Platform, Text, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import { cloudSettingsVisible } from "../../src/services/cloud/featureAvailability";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import SettingsSection from "./SettingsSection";
import { googleDriveAuthAvailable } from "../../src/services/cloud/drive/nativeAuth";
import { runCloudDiagnostics, type DiagnosticsResult } from "../../src/services/cloud/drive/diagnostics";

export default function CloudDiagnosticsSection({embedded=false}:{embedded?:boolean}={}) {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DiagnosticsResult>();
  const [error, setError] = useState<string>();
  if (!cloudSettingsVisible(Constants.expoConfig?.extra?.appVariant, Platform.OS)) return null;
  const available = googleDriveAuthAvailable();

  const run = async () => {
    setBusy(true); setError(undefined); setResult(undefined);
    try { setResult(await runCloudDiagnostics()); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Cloud diagnostics failed."); }
    finally { setBusy(false); }
  };
  const content=(
      <View style={{ padding: embedded?12:16, gap: 10 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: "500" }}>Google Drive diagnostics</Text>
        <Text style={{ color: colors.secondaryText, fontSize: 13 }}>
          Tests authorization, storage quota, synthetic PDF transfer and revision synchronization in a separate Drive folder. Your existing score library is not accessed or changed.
        </Text>
        <TouchableOpacity disabled={busy || !available} onPress={() => AppAlert.alert(
          "Run cloud diagnostics?",
          "This creates or reuses AriaScore Cloud Diagnostics in your Google Drive and uploads a small synthetic PDF and revision. No personal scores are uploaded.",
          [{ text: "Cancel", style: "cancel" }, { text: "Run test", onPress: () => { void run(); } }],
        )} style={{ paddingVertical: 12, alignItems: "center", opacity: busy || !available ? 0.5 : 1 }}>
          {busy ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.accent, fontWeight: "600" }}>Run diagnostic test</Text>}
        </TouchableOpacity>
        {!available && <Text style={{ color: colors.secondaryText }}>Requires a compatible Android build.</Text>}
        {error && <Text accessibilityRole="alert" style={{ color: colors.text }}>Test failed: {error}</Text>}
        {result && <View style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontWeight: "600" }}>Diagnostic test passed</Text>
          <Text style={{ color: colors.secondaryText }}>Account: {result.account}</Text>
          <Text style={{ color: colors.secondaryText }}>Drive usage: {result.quota}</Text>
          <Text style={{ color: colors.secondaryText }}>Revisions sent: {result.published} · received: {result.received}</Text>
          <Text style={{ color: colors.secondaryText }}>Known synthetic scores: {result.verified}</Text>
          <Text style={{ color: colors.secondaryText }}>PDF upload/download checksum verified.</Text>
          <Text style={{ color: colors.secondaryText }}>Previous synthetic PDF: {result.previousPdfVerified ? "Download verified" : "None verified yet"}</Text>
        </View>}
      </View>
  );
  return embedded?content:<SettingsSection title="Cloud diagnostics">{content}</SettingsSection>;
}
