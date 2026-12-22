import { AppAlert } from "../../utils/appAlert";
import React, { useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Updates from "expo-updates";
import { useNavigation } from "@react-navigation/native";
import { getCloudOperation } from "../../src/services/cloud/drive/liveLibrary";
import { useAppTheme } from "../../utils/theme/useAppTheme";

type Operation = "checking" | "downloading" | "restarting";
type Feedback = { text: string; error?: boolean };

export default function SoftwareUpdatesCard() {
  const { colors } = useAppTheme();
  const navigation = useNavigation();
  const {
    isChecking,
    isDownloading,
    isUpdateAvailable,
    isUpdatePending,
    isStartupProcedureRunning,
  } = Updates.useUpdates();
  const [operation, setOperation] = useState<Operation | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const inFlight = useRef(false);

  const enabled = Updates.isEnabled && !__DEV__;
  const pending = enabled && (isUpdatePending || downloaded);
  const busy = operation !== null || (enabled &&
    (isChecking || isDownloading || isStartupProcedureRunning));
  const embedded = Updates.isEmbeddedLaunch;
  const runningBundle = !enabled
    ? "Built-in version"
    : Updates.isEmergencyLaunch
      ? "Recovery version"
      : embedded
        ? "Built-in version"
        : "OTA update";

  const createdAt = Updates.createdAt;
  const updateDate = createdAt && Number.isFinite(createdAt.getTime())
    ? createdAt.toLocaleString()
    : null;

  async function checkAndDownload() {
    if (!enabled || busy || pending || inFlight.current) return;
    inFlight.current = true;
    setFeedback(null);
    setOperation("checking");
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable && !result.isRollBackToEmbedded) {
        setFeedback({ text: "No new compatible update is available." });
        return;
      }

      setOperation("downloading");
      const fetched = await Updates.fetchUpdateAsync();
      if (fetched.isNew || fetched.isRollBackToEmbedded) {
        setDownloaded(true);
        // The user explicitly requested the update from About. Apply it once
        // downloaded, but never restart another screen or interrupt cloud work.
        if (navigation.isFocused() && AppState.currentState === "active" && getCloudOperation() === "idle") {
          setOperation("restarting");
          try { await Updates.reloadAsync(); }
          catch (error) {
            console.warn("Software update restart failed", error);
            setFeedback({ text: "Update downloaded. Restart to apply it.", error: true });
          }
        }
      } else {
        setFeedback({ text: "No new update was downloaded. You can check again." });
      }
    } catch (error) {
      console.warn("Software update check or download failed", error);
      setFeedback({
        text: "Unable to retrieve updates. Check your connection and try again.",
        error: true,
      });
    } finally {
      inFlight.current = false;
      setOperation(null);
    }
  }

  function confirmRestart() {
    if (!enabled || busy || !pending || inFlight.current) return;
    AppAlert.alert(
      "Restart AriaScore?",
      "The downloaded update will be applied when AriaScore restarts. Make sure you have finished any work in the reader.",
      [
        { text: "Later", style: "cancel" },
        {
          text: "Restart",
          onPress: async () => {
            if (inFlight.current) return;
            inFlight.current = true;
            setOperation("restarting");
            setFeedback(null);
            try {
              await Updates.reloadAsync();
              // A successful reload replaces this JavaScript instance.
            } catch (error) {
              console.warn("Software update restart failed", error);
              setOperation(null);
              inFlight.current = false;
              setFeedback({
                text: "Unable to restart. Close and reopen AriaScore to apply the update.",
                error: true,
              });
            }
          },
        },
      ],
    );
  }

  const status = !enabled
    ? "OTA updates are unavailable in this build."
    : operation === "restarting"
      ? "Restarting AriaScore…"
      : operation === "downloading" || isDownloading
        ? "Downloading update…"
        : operation === "checking" || isChecking || isStartupProcedureRunning
          ? "Checking for updates…"
          : feedback?.error
            ? feedback.text
            : pending
              ? "An update is ready to apply. Restart now or close and reopen AriaScore later."
              : feedback?.text ?? (isUpdateAvailable
              ? "An update is available."
              : "Updates are checked automatically at startup. Downloaded updates apply on restart.");

  const rows: Array<{ label: string; value: string }> = [
    { label: "Running version", value: runningBundle },
    { label: "Update channel", value: Updates.channel ?? "Not configured" },
    { label: "Runtime version", value: Updates.runtimeVersion ?? "Not configured" },
    ...(updateDate ? [{ label: embedded ? "Bundle created" : "Update created", value: updateDate }] : []),
    ...(Updates.updateId ? [{ label: "Update ID", value: Updates.updateId }] : []),
  ];

  const actionTitle = busy
    ? operation === "restarting" ? "Restarting…" : operation === "downloading" || isDownloading ? "Downloading…" : "Checking…"
    : pending ? "Restart to Apply Update" : isUpdateAvailable ? "Download Update" : "Check for Updates";

  return (
    <View style={{
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 22,
      marginBottom: 20,
      elevation: 1,
    }}>
      <Text style={{
        fontSize: 21,
        fontWeight: "700",
        marginBottom: 12,
        color: colors.text,
      }}>
        Software Updates
      </Text>

      <View style={{ marginBottom: 14 }}>
        {rows.map(({ label, value }, index) => (
          <View key={label} style={{
            paddingVertical: 10,
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: colors.separator,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}>
            <Text style={{ flex: 1, fontSize: 14, color: colors.secondaryText }}>
              {label}
            </Text>
            <Text selectable style={{
              flex: 1.4,
              textAlign: "right",
              fontSize: 14,
              color: label === "Running version" && enabled && !embedded && !Updates.isEmergencyLaunch
                ? colors.success : colors.text,
              fontWeight: label === "Running version" ? "600" : "400",
            }}>
              {value}
            </Text>
          </View>
        ))}
      </View>

      <Text accessibilityLiveRegion="polite" style={{
        fontSize: 15,
        lineHeight: 22,
        color: !busy && feedback?.error ? colors.danger : colors.secondaryText,
        marginBottom: enabled ? 14 : 0,
      }}>
        {status}
      </Text>

      {enabled && (
        <View style={{ alignItems: "center", justifyContent: "center", width: "100%" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={pending ? confirmRestart : checkAndDownload}
            style={{ paddingVertical: 10, paddingHorizontal: 12, opacity: busy ? 0.65 : 1 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
              {busy ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name={pending ? "refresh-outline" : "cloud-download-outline"} size={20} color={colors.accent} />
              )}
              <Text style={{ fontSize: 16, fontWeight: "700", color: colors.accent, textAlign: "center" }}>
                {actionTitle}
              </Text>
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
}
