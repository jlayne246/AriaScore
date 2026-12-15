import React, { useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { exportOriginalScore } from "../../src/services/export/scoreExport";
import { scoreExportFilename } from "../../src/services/export/scoreExportFilename";

type Props = { uri: string; title: string; totalPages: number; onClose: () => void };
type Destination = "save" | "share";
type Stage = "format" | "options" | "destination" | "complete";

const formats = [
  { name: "PDF", icon: "document-text-outline", description: "Original score", available: true },
  { name: "Annotated PDF", icon: "create-outline", description: "Include markings", available: false },
  { name: "AriaScore", icon: "cube-outline", description: "Editable package", available: false },
] as const;

export default function ScoreExportModal({ uri, title, totalPages, onClose }: Props) {
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const [stage, setStage] = useState<Stage>("format");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const filename = scoreExportFilename(title);
  const narrow = width < 380;

  const back = () => {
    if (lock.current) return;
    setError(null);
    if (stage === "destination") setStage("options");
    else if (stage === "options") setStage("format");
    else onClose();
  };
  const close = () => { if (!lock.current) onClose(); };

  const runExport = async (destination: Destination) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await exportOriginalScore(uri, title, destination);
      if (result === "saved") setStage("complete");
      else if (result === "shared") onClose();
    } catch (e) {
      console.warn("[ScoreExport] Export failed:", e);
      setError("Unable to export the PDF. Check that the score and destination are available, then try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const heading = stage === "format" ? "Export Score" : stage === "options" ? "PDF" : stage === "destination" ? "Export Destination" : "Export Complete";

  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.action, { backgroundColor: colors.surfaceSecondary, opacity: disabled ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={23} color={colors.accent} />
      <Text style={[styles.actionText, { color: colors.text }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.tertiaryText} />
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={back} supportedOrientations={["portrait", "portrait-upside-down", "landscape-left", "landscape-right"]}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View accessibilityViewIsModal style={[styles.panel, { backgroundColor: colors.elevated, width: Math.min(width - 32, 560), maxHeight: height - 64 }]}>
          <View style={[styles.header, { borderBottomColor: colors.separator }]}>
            <View style={styles.headerSide}>
              {stage !== "format" && stage !== "complete" && (
                <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy} onPress={back} style={styles.headerButton}>
                  <Ionicons name="chevron-back" size={25} color={colors.accent} />
                </Pressable>
              )}
            </View>
            <View style={styles.headerTitle}>
              <Text style={[styles.heading, { color: colors.text }]}>{heading}</Text>
              <Text numberOfLines={1} style={{ color: colors.secondaryText, fontSize: 13 }}>{title}</Text>
            </View>
            <View style={styles.headerSide}>
              <Pressable accessibilityRole="button" accessibilityLabel="Close export" disabled={busy} onPress={close} style={styles.headerButton}>
                <Ionicons name="close" size={24} color={colors.accent} />
              </Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            {stage === "format" && (
              <>
                <Text style={[styles.section, { color: colors.secondaryText }]}>CHOOSE FORMAT</Text>
                <View style={[styles.formats, narrow && { flexDirection: "column" }]}>
                  {formats.map(format => (
                    <Pressable key={format.name} disabled={!format.available} accessibilityRole="button"
                      accessibilityLabel={format.name + (format.available ? "" : ", coming soon")}
                      accessibilityState={{ disabled: !format.available }}
                      onPress={() => setStage("options")}
                      style={[styles.format, { backgroundColor: colors.surfaceSecondary, opacity: format.available ? 1 : 0.55 }]}>
                      <View style={[styles.document, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <Ionicons name={format.icon} size={36} color={colors.accent} />
                      </View>
                      <Text style={[styles.formatName, { color: colors.text }]}>{format.name}</Text>
                      <Text style={[styles.detail, { color: colors.secondaryText }]}>{format.description}</Text>
                      {!format.available && <Text style={[styles.detail, { color: colors.secondaryText }]}>Coming soon</Text>}
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            {stage === "options" && (
              <>
                <Text style={[styles.section, { color: colors.secondaryText }]}>PAGE RANGE</Text>
                <View style={[styles.action, { backgroundColor: colors.surfaceSecondary }]}>
                  <Ionicons name="checkmark-circle" size={23} color={colors.accent} />
                  <Text style={[styles.actionText, { color: colors.text }]}>Entire score</Text>
                  <Text style={{ color: colors.secondaryText }}>{totalPages > 0 ? "1–" + totalPages : "All pages"}</Text>
                </View>
                <Text style={[styles.explanation, { color: colors.secondaryText }]}>Custom page ranges and setlist excerpts will be available with selected-page export.</Text>
                <Text style={[styles.section, { color: colors.secondaryText }]}>PAGE DIMENSIONS</Text>
                <View style={[styles.action, { backgroundColor: colors.surfaceSecondary }]}>
                  <Text style={[styles.actionText, { color: colors.text }]}>Original</Text>
                  <Ionicons name="checkmark" size={22} color={colors.accent} />
                </View>
                <Text style={[styles.explanation, { color: colors.secondaryText }]}>The full original PDF is preserved without AriaScore annotations.</Text>
                {action("Continue", "arrow-forward-outline", () => setStage("destination"))}
              </>
            )}
            {stage === "destination" && (
              <>
                <Text style={[styles.section, { color: colors.secondaryText }]}>FILE</Text>
                <Text selectable style={{ color: colors.text, fontWeight: "600", fontSize: 16 }}>{filename}</Text>
                <Text style={[styles.explanation, { color: colors.secondaryText }]}>Original PDF · Entire score</Text>
                {Platform.OS === "android" && action("Save to folder", "folder-open-outline", () => void runExport("save"), busy)}
                {action("Share PDF", "share-outline", () => void runExport("share"), busy)}
                {busy && <View style={styles.progress}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.secondaryText }}>Exporting…</Text></View>}
                {error && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>{error}</Text>}
              </>
            )}
            {stage === "complete" && (
              <>
                <View style={styles.progress}><Ionicons name="checkmark-circle" size={32} color={colors.success} /><Text style={{ color: colors.text, fontSize: 16 }}>PDF saved to the selected folder.</Text></View>
                {action("Done", "checkmark-outline", close)}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", alignItems: "center", padding: 16 },
  panel: { borderRadius: 18, overflow: "hidden", elevation: 12 },
  header: { flexDirection: "row", alignItems: "center", padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerSide: { width: 44, alignItems: "center" },
  headerButton: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, alignItems: "center", gap: 4 },
  heading: { fontSize: 19, fontWeight: "700", textAlign: "center" },
  content: { padding: 18, gap: 12 },
  section: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  formats: { flexDirection: "row", gap: 8 },
  format: { flex: 1, minWidth: 0, alignItems: "center", padding: 12, borderRadius: 12, gap: 7 },
  document: { width: 64, height: 84, borderRadius: 5, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  formatName: { fontSize: 14, fontWeight: "700", textAlign: "center" },
  detail: { fontSize: 11, textAlign: "center" },
  action: { flexDirection: "row", alignItems: "center", padding: 14, minHeight: 52, borderRadius: 10, gap: 10 },
  actionText: { flex: 1, fontSize: 15, fontWeight: "600" },
  explanation: { fontSize: 13, lineHeight: 19 },
  progress: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10, paddingVertical: 8 },
});
