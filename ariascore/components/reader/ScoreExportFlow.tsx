import React, { useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Rect, Line, Ellipse, Path } from "react-native-svg";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { exportOriginalScore } from "../../src/services/export/scoreExport";
import { scoreExportFilename } from "../../src/services/export/scoreExportFilename";

export type ExportStage = "format" | "options" | "destination" | "complete";
type Props = {
  uri: string; title: string; totalPages: number;
  stage: ExportStage; onStageChange: (stage: ExportStage) => void;
  lockRef: React.RefObject<boolean>;
  onBusyChange: (busy: boolean) => void;
  onExit: () => void;
};
const formats = [
  { name: "PDF", kind: "pdf", available: true },
  { name: "Annotated PDF", kind: "annotated", available: false },
  { name: "AriaScore", kind: "package", available: false },
] as const;

function FormatPreview({ kind }: { kind: typeof formats[number]["kind"] }) {
  return <Svg width={64} height={88} viewBox="0 0 64 88">
    <Rect x={1} y={1} width={62} height={86} rx={4} fill="#FAFAF7" stroke="#C9CDD3" />
    {kind === "package" ? <Path d="M32 23 L48 32 L48 51 L32 61 L16 51 L16 32 Z M16 32 L32 42 L48 32 M32 42 V61" stroke="#508BB8" strokeWidth={2} fill="none" strokeLinejoin="round" /> : <>
      <Rect x={19} y={9} width={26} height={2} fill="#50545A" />
      {[0,1,2,3].map(row => <React.Fragment key={row}>
        {[0,1,2,3,4].map(line => <Line key={line} x1={7} x2={57} y1={19+row*16+line*2} y2={19+row*16+line*2} stroke="#45484C" strokeWidth={0.45} />)}
        {[0,1,2,3,4,5].map(note => { const x=11+note*8, y=22+row*16+(note%3)*2; return <React.Fragment key={note}><Ellipse cx={x} cy={y} rx={2} ry={1.3} fill="#333" /><Line x1={x+1.7} x2={x+1.7} y1={y} y2={y-6} stroke="#333" strokeWidth={0.7} /></React.Fragment>; })}
      </React.Fragment>)}
      {kind === "annotated" && <><Path d="M10 37 L36 37" stroke="#F0C34C" strokeWidth={6} opacity={0.55} /><Ellipse cx={45} cy={55} rx={9} ry={6} stroke="#B94646" strokeWidth={1.5} fill="none" /><Path d="M14 72 L18 75 L25 66" stroke="#376FAF" strokeWidth={1.5} fill="none" /></>}
    </>}
  </Svg>;
}

export default function ScoreExportFlow({ uri, title, totalPages, stage, onStageChange, lockRef, onBusyChange, onExit }: Props) {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runExport(destination: "save" | "share") {
    if (lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    onBusyChange(true);
    setError(null);
    try {
      const result = await exportOriginalScore(uri, title, destination);
      if (result === "saved") onStageChange("complete");
      else if (result === "shared") onExit();
    } catch (e) {
      console.warn("[ScoreExport]", e);
      setError("Unable to export the PDF. Check the score and destination, then try again.");
    } finally {
      lockRef.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  const section = (label: string) => <Text style={[styles.section, { color: colors.secondaryText }]}>{label}</Text>;
  const row = (label: string, value: string) => <View style={[styles.row, { borderBottomColor: colors.separator }]}><Text style={[styles.label, { color: colors.text }]}>{label}</Text><Text style={{ color: colors.secondaryText, fontSize: 13 }}>{value}</Text></View>;
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, press: () => void) => <Pressable accessibilityRole="button" disabled={busy} onPress={press} style={[styles.row, { borderBottomColor: colors.separator, opacity: busy ? 0.5 : 1 }]}><Ionicons name={icon} size={21} color={colors.accent} /><Text style={[styles.label, { color: colors.text }]}>{label}</Text><Ionicons name="chevron-forward" size={16} color={colors.tertiaryText} /></Pressable>;

  return <View style={styles.content}>
    {stage === "format" && <>
      <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>{title}</Text>
      <View style={styles.formats}>
        {formats.map(format => <Pressable key={format.kind} disabled={!format.available || lockRef.current}
          accessibilityRole="button" accessibilityState={{ disabled: !format.available || lockRef.current }}
          accessibilityLabel={format.name + (format.available ? "" : ", coming soon")}
          onPress={() => { setError(null); onStageChange("options"); }} style={[styles.tile, { opacity: format.available ? 1 : 0.48 }]}>
          <View style={styles.preview}><FormatPreview kind={format.kind} /></View>
          <Text style={[styles.tileName, { color: colors.text }]}>{format.name}</Text>
          {!format.available && <Text style={[styles.note, { color: colors.secondaryText }]}>Coming soon</Text>}
        </Pressable>)}
      </View>
      <Text style={[styles.hint, { color: colors.secondaryText }]}>Choose a format to continue.</Text>
    </>}
    {stage === "options" && <>
      {section("PAGE RANGE")}
      {row("Entire score", totalPages > 0 ? "1–" + totalPages : "All pages")}
      {section("PAGE DIMENSIONS")}
      {row("Original", "✓")}
      <Text style={[styles.hint, { color: colors.secondaryText }]}>Exports the complete source PDF without annotations.</Text>
      <Pressable accessibilityRole="button" onPress={() => { setError(null); onStageChange("destination"); }} style={[styles.primary, { backgroundColor: colors.accent }]}><Text style={{ color: colors.onAccent, fontWeight: "600" }}>Continue</Text><Ionicons name="chevron-forward" size={17} color={colors.onAccent} /></Pressable>
    </>}
    {stage === "destination" && <>
      <View style={styles.file}><Ionicons name="document-text-outline" size={28} color={colors.accent} /><View style={{ flex: 1 }}><Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>{scoreExportFilename(title)}</Text><Text style={[styles.note, { color: colors.secondaryText }]}>PDF · Entire score</Text></View></View>
      {Platform.OS === "android" && action("Save to folder", "folder-open-outline", () => void runExport("save"))}
      {action("Share PDF", "share-outline", () => void runExport("share"))}
      {busy && <View style={styles.file}><ActivityIndicator color={colors.accent}/><Text style={{ color: colors.secondaryText }}>Exporting…</Text></View>}
      {error && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>{error}</Text>}
    </>}
    {stage === "complete" && <>
      <View style={styles.file}><Ionicons name="checkmark-circle" size={27} color={colors.success}/><Text style={[styles.label, { color: colors.text }]}>PDF saved to the selected folder.</Text></View>
      {action("Done", "checkmark-outline", onExit)}
    </>}
  </View>;
}
const styles = StyleSheet.create({
  content: { paddingVertical: 12, gap: 10 },
  title: { fontSize: 14, fontWeight: "600" },
  formats: { flexDirection: "row", gap: 4, paddingVertical: 8 },
  tile: { flex: 1, minWidth: 0, alignItems: "center", gap: 5, paddingVertical: 6 },
  preview: { borderRadius: 5, elevation: 2, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } },
  tileName: { textAlign: "center", fontSize: 12, fontWeight: "600" },
  note: { fontSize: 11 },
  hint: { fontSize: 12, lineHeight: 17 },
  section: { fontSize: 10, fontWeight: "700", letterSpacing: 0.7, marginTop: 4 },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { flex: 1, fontSize: 14 },
  primary: { minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7 },
  file: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 },
});
