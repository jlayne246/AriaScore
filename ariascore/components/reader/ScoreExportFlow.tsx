import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Rect, Line, Ellipse, Path } from "react-native-svg";
import { AnnotationObjectLayer } from "../../src/services/annotations/AnnotationObjectLayer";
import { isAnnotationObject, type Annotation } from "../../src/services/annotations/types";
import { loadVisibleAnnotations } from "../../src/services/annotations/annotationRepository";
import { getContainedPageRect } from "../../src/services/annotations/pageGeometry";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { exportScore, type PageRange } from "../../src/services/export/scoreExport";
import { scoreExportFilename } from "../../src/services/export/scoreExportFilename";

export type ExportStage = "format" | "options" | "destination" | "complete";
type Props = {
  uri: string; title: string; attribution?: string; totalPages: number;
  musicId: number; format: "pdf" | "annotated"; onFormatChange: (format: "pdf" | "annotated") => void;
  thumbnailUri?: string; annotations: Annotation[]; currentPage: number; minimumPage: number; maximumPage: number;
  allowCurrentPage?: boolean;
  stage: ExportStage; onStageChange: (stage: ExportStage) => void;
  lockRef: React.RefObject<boolean>;
  onBusyChange: (busy: boolean) => void;
  onExit: () => void;
};
const formats = [
  { name: "PDF", kind: "pdf", available: true },
  { name: "Annotated PDF", kind: "annotated", available: true },
  { name: "AriaScore", kind: "package", available: false },
] as const;

function FormatPreview({ kind }: { kind: typeof formats[number]["kind"] }) {
  return <Svg width={80} height={110} viewBox="0 0 64 88">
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

function ScoreThumbnail({ uri, annotated, annotations }: { uri: string; annotated: boolean; annotations: Annotation[] }) {
  const [dimensions, setDimensions] = useState<{ uri: string; width: number; height: number }>();
  useEffect(() => {
    let active = true;
    Image.getSize(uri, (width, height) => { if (active) setDimensions({ uri, width, height }); }, () => {});
    return () => { active = false; };
  }, [uri]);
  const rect = dimensions?.uri === uri ? getContainedPageRect(80, 110, dimensions.width, dimensions.height) : null;
  // Render object bounds in a larger logical page and scale down, so minimum
  // touch-target dimensions do not distort tiny preview markings.
  const scale = 0.125;
  const visibleObjects = annotations.filter(isAnnotationObject).filter(item => item.type !== "link" || item.appearance !== "hotspot");
  return <View pointerEvents="none" style={{ width: 80, height: 110, backgroundColor: "#FAFAF7", borderRadius: 4, overflow: "hidden" }}>
    <Image source={{ uri }} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
    {annotated && rect && rect.width > 0 && rect.height > 0 && <View style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.width, height: rect.height, overflow: "hidden" }}>
      <Svg width={rect.width} height={rect.height} style={StyleSheet.absoluteFill}>
        {annotations.filter(item => !isAnnotationObject(item)).map(stroke => {
          if (isAnnotationObject(stroke) || !stroke.points.length) return null;
          const points = stroke.points.map((point, i) => (i ? "L" : "M") + point.x * rect.width + " " + point.y * rect.height).join(" ");
          const d = stroke.points.length === 1 ? points + " l0.01 0" : points;
          return <Path key={stroke.id} d={d} stroke={stroke.color} strokeWidth={stroke.strokeWidth * rect.width} opacity={stroke.opacity} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
        })}
      </Svg>
      <View style={{ position: "absolute", left: 0, top: 0, width: rect.width / scale, height: rect.height / scale, transform: [{ scale }], transformOrigin: "top left" }}>
        <AnnotationObjectLayer objects={visibleObjects} width={rect.width / scale} height={rect.height / scale} editing={false} />
      </View>
    </View>}
  </View>;
}

export default function ScoreExportFlow({ uri, title, attribution, totalPages, thumbnailUri, annotations, musicId, format, onFormatChange, currentPage, minimumPage, maximumPage, allowCurrentPage = true, stage, onStageChange, lockRef, onBusyChange, onExit }: Props) {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [rangeMode, setRangeMode] = useState<"all" | "excerpt" | "current" | "custom">("all");
  const [start, setStart] = useState(String(minimumPage));
  const [end, setEnd] = useState(String(maximumPage));
  const hasExcerpt = minimumPage > 1 || maximumPage < totalPages;
  const range: PageRange | undefined = rangeMode === "all" ? undefined :
    rangeMode === "excerpt" ? { start: minimumPage, end: maximumPage } :
    rangeMode === "current" ? { start: currentPage, end: currentPage } :
    { start: Number(start), end: Number(end) };
  const valid = !range || (Number.isInteger(range.start) && Number.isInteger(range.end) && range.start >= 1 && range.end >= range.start && range.end <= totalPages);
  const rangeLabel = range ? (range.start === range.end ? "Page " + range.start : "Pages " + range.start + "–" + range.end) : "Entire score";
  const exportTitle = (range ? title + " (" + rangeLabel + ")" : title) + (format === "annotated" ? " - Annotated" : "");
  const [error, setError] = useState<string | null>(null);

  async function runExport(destination: "save" | "share") {
    if (lockRef.current || !valid) return;
    lockRef.current = true;
    setBusy(true);
    onBusyChange(true);
    setError(null);
    try {
      const savedAnnotations = format === "annotated" ? await loadVisibleAnnotations(musicId) : undefined;
      const result = await exportScore(uri, exportTitle, destination, range, savedAnnotations);
      if (result === "saved") onStageChange("complete");
      else if (result === "shared") onExit();
    } catch (e) {
      console.warn("[ScoreExport]", e);
      setError(e instanceof Error ? e.message : "Unable to export the PDF. Please try again.");
    } finally {
      lockRef.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  const section = (label: string) => <Text style={[styles.section, { color: colors.secondaryText }]}>{label}</Text>;

  return <View style={styles.content}>
    {stage === "format" && <>
      <View style={styles.formatIdentity}>
        <Text numberOfLines={2} style={[styles.formatTitle, { color: colors.text }]}>{title}</Text>
        {!!attribution?.trim() && <Text numberOfLines={2} style={[styles.formatAttribution, { color: colors.secondaryText }]}>{attribution.trim()}</Text>}
      </View>
      {section("EXPORT FORMAT")}
      <View style={styles.formats}>
        {formats.map(format => <Pressable key={format.kind} disabled={!format.available || lockRef.current}
          accessibilityRole="button" accessibilityState={{ disabled: !format.available || lockRef.current }}
          accessibilityLabel={format.name + (format.available ? "" : ", coming soon")}
          onPress={() => { if (format.kind !== "package") { onFormatChange(format.kind); setError(null); onStageChange("options"); } }} style={[styles.tile, { backgroundColor: colors.surfaceSecondary, opacity: format.available ? 1 : 0.65 }]}>
          <View style={styles.preview}>
            {thumbnailUri && format.kind !== "package" ? <ScoreThumbnail uri={thumbnailUri} annotated={format.kind === "annotated"} annotations={annotations.filter(item => item.pageIndex === currentPage - 1)} /> : <FormatPreview kind={format.kind} />}
            {format.kind === "annotated" && (
              <View pointerEvents="none" style={[styles.annotationBadge, { backgroundColor: colors.accent, borderColor: colors.elevated }]}>
                <Svg width={14} height={14} viewBox="0 0 24 24" pointerEvents="none">
                  <Path d="M5 15.5 L15.5 5 L19 8.5 L8.5 19 L5 19 Z M13.5 7 L17 10.5" fill="none" stroke={colors.onAccent} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
            )}
          </View>
          <Text style={[styles.tileName, { color: colors.text }]}>{format.name}</Text>
          {!format.available && <Text style={[styles.note, { color: colors.secondaryText }]}>Coming soon</Text>}
        </Pressable>)}
      </View>
      <Text style={[styles.hint, { color: colors.secondaryText, textAlign: "center" }]}>Choose a format to continue.</Text>
    </>}
    {stage === "options" && <>
      {section("PAGE RANGE")}
      <View style={{ gap: 0 }}>
      {([["all", "Entire score"], ...(hasExcerpt ? [["excerpt", "Setlist excerpt"]] : []), ...(allowCurrentPage ? [["current", "Current page"]] : []), ["custom", "Custom range"]] as const).map(([mode, label]) =>
        <Pressable key={mode} accessibilityRole="radio" accessibilityState={{ checked: rangeMode === mode }} onPress={() => setRangeMode(mode as typeof rangeMode)} style={[styles.row, styles.rangeRow, { borderBottomColor: colors.separator }]}>
          <Ionicons name={rangeMode === mode ? "radio-button-on" : "radio-button-off"} size={21} color={rangeMode === mode ? colors.accent : colors.secondaryText} />
          <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
          <Text style={{ color: colors.secondaryText, fontSize: 12 }}>{mode === "all" ? "1–" + totalPages : mode === "excerpt" ? minimumPage + "–" + maximumPage : mode === "current" ? String(currentPage) : ""}</Text>
        </Pressable>)}
      </View>
      {rangeMode === "custom" && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {[{ label: "Start page", value: start, change: setStart }, { label: "End page", value: end, change: setEnd }].map(field => {
          const value = Number(field.value);
          const step = (delta: number) => {
            const fallback = delta > 0 ? 0 : totalPages + 1;
            const current = field.value.trim() && Number.isInteger(value) ? value : fallback;
            field.change(String(Math.max(1, Math.min(totalPages, current + delta))));
          };
          return <View key={field.label} style={{ flex: 1, minWidth: 125, gap: 5 }}>
            <Text style={{ color: colors.secondaryText, fontSize: 12 }}>{field.label}</Text>
            <View style={[styles.stepper, { borderColor: colors.secondaryText, backgroundColor: colors.surface }]}>
              {[-1, 1].map(delta => {
                const disabled = totalPages < 1 || (Number.isInteger(value) && field.value.trim() !== "" && (delta < 0 ? value <= 1 : value >= totalPages));
                const control = <Pressable key={delta} accessibilityRole="button" accessibilityLabel={(delta < 0 ? "Decrease " : "Increase ") + field.label.toLowerCase()} disabled={disabled} onPress={() => step(delta)} style={[styles.stepButton, { opacity: disabled ? 0.35 : 1 }]}>
                  <Ionicons name={delta < 0 ? "remove" : "add"} size={20} color={colors.accent} />
                </Pressable>;
                return delta < 0 ? <React.Fragment key={delta}>{control}<TextInput accessibilityLabel={field.label} keyboardType="number-pad" value={field.value} onChangeText={text => field.change(text.replace(/[^0-9]/g, ""))} style={[styles.stepInput, { color: colors.text, borderColor: colors.separator }]} /></React.Fragment> : control;
              })}
            </View>
          </View>;
        })}
      </View>}
      {!valid && <Text style={{ color: colors.danger }}>Enter a valid page range between 1 and {totalPages}.</Text>}
      <Text style={[styles.hint, { color: colors.secondaryText }]}>{format === "annotated" ? "Includes saved markings. Links within the exported pages remain interactive." : "Original page dimensions and notation are preserved."}</Text>
      <Pressable accessibilityRole="button" disabled={!valid} onPress={() => { setError(null); onStageChange("destination"); }} style={[styles.primary, { backgroundColor: colors.accent, opacity: valid ? 1 : 0.45 }]}><Text style={{ color: colors.onAccent, fontWeight: "600" }}>Continue</Text><Ionicons name="chevron-forward" size={17} color={colors.onAccent} /></Pressable>
    </>}
    {stage === "destination" && <>
      <View style={[styles.savedFile, styles.destinationFile, { backgroundColor: colors.surfaceSecondary }]}>
        <View style={[styles.destinationIcon, { backgroundColor: colors.elevated }]}>
          <Ionicons name="document-text-outline" size={26} color={colors.accent} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>{scoreExportFilename(exportTitle)}</Text>
          <Text style={[styles.hint, { color: colors.secondaryText }]}>{format === "annotated" ? "Annotated PDF" : "PDF"} · {rangeLabel}</Text>
        </View>
      </View>
      {section("EXPORT OPTIONS")}
      <View style={{ gap: 8 }}>
        {Platform.OS === "android" && (
          <Pressable accessibilityRole="button" accessibilityLabel="Save to folder" disabled={busy} onPress={() => void runExport("save")}
            style={[styles.destinationAction, { backgroundColor: colors.accent, opacity: busy ? 0.5 : 1 }]}>
            <Ionicons name="folder-open-outline" size={23} color={colors.onAccent} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={[styles.destinationTitle, { color: colors.onAccent }]}>Save to folder</Text>
              <Text style={[styles.note, { color: colors.onAccent, opacity: 0.8 }]}>Choose a location on your device</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.onAccent} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Share PDF" disabled={busy} onPress={() => void runExport("share")}
          style={[styles.destinationAction, { backgroundColor: Platform.OS === "android" ? colors.surfaceSecondary : colors.accent, opacity: busy ? 0.5 : 1 }]}>
          <Ionicons name="share-outline" size={23} color={Platform.OS === "android" ? colors.accent : colors.onAccent} />
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={[styles.destinationTitle, { color: Platform.OS === "android" ? colors.text : colors.onAccent }]}>Share PDF</Text>
            <Text style={[styles.note, { color: Platform.OS === "android" ? colors.secondaryText : colors.onAccent }]}>Send or open in another app</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={Platform.OS === "android" ? colors.tertiaryText : colors.onAccent} />
        </Pressable>
      </View>
      {busy && <View style={styles.file}><ActivityIndicator color={colors.accent}/><Text style={{ color: colors.secondaryText }}>Exporting…</Text></View>}
      {error && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>{error}</Text>}
    </>}
    {stage === "complete" && <>
      <View style={styles.completion}>
        <Ionicons name="checkmark-circle" size={48} color={colors.success} />
        <Text accessibilityRole="header" style={[styles.completionTitle, { color: colors.text }]}>Export successful</Text>
        <Text style={[styles.hint, { color: colors.secondaryText, textAlign: "center" }]}>Your PDF has been saved to the selected folder.</Text>
        <View style={[styles.savedFile, { backgroundColor: colors.surfaceSecondary }]}>
          <Ionicons name="document-text-outline" size={26} color={colors.accent} />
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>{scoreExportFilename(exportTitle)}</Text>
            <Text style={[styles.note, { color: colors.secondaryText }]}>{format === "annotated" ? "Annotated PDF" : "PDF"} · {rangeLabel}</Text>
          </View>
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={onExit} style={[styles.primary, { backgroundColor: colors.accent }]}>
        <Text style={{ color: colors.onAccent, fontWeight: "600" }}>Done</Text>
      </Pressable>
    </>}
  </View>;
}
const styles = StyleSheet.create({
  content: { paddingVertical: 12, gap: 10 },
  title: { fontSize: 14, fontWeight: "600" },
  formatIdentity: { alignItems: "center", gap: 4, paddingTop: 2, paddingBottom: 5 },
  formatTitle: { fontSize: 16, fontWeight: "700", textAlign: "center" },
  formatAttribution: { fontSize: 12, textAlign: "center", lineHeight: 17 },
  formats: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  tile: { flex: 1, minWidth: 0, alignItems: "center", gap: 6, paddingVertical: 10, borderRadius: 9 },
  annotationBadge: { position: "absolute", right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: "center", justifyContent: "center", zIndex: 2 },
  completion: { alignItems: "center", gap: 9, paddingVertical: 12 },
  completionTitle: { fontSize: 18, fontWeight: "700", textAlign: "center" },
  savedFile: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 9, padding: 12, marginTop: 5 },
  destinationFile: { marginTop: 0, marginBottom: 4 },
  destinationIcon: { width: 42, height: 46, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  destinationAction: { minHeight: 60, borderRadius: 9, flexDirection: "row", alignItems: "center", padding: 12, gap: 12 },
  destinationTitle: { fontSize: 14, fontWeight: "600" },
  preview: { borderRadius: 5, elevation: 2, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } },
  tileName: { textAlign: "center", fontSize: 12, fontWeight: "600" },
  note: { fontSize: 11 },
  hint: { fontSize: 12, lineHeight: 17 },
  section: { fontSize: 10, fontWeight: "700", letterSpacing: 0.7, marginTop: 4 },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  rangeRow: { minHeight: 42 },
  stepper: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 8, overflow: "hidden" },
  stepButton: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  stepInput: { flex: 1, minWidth: 0, height: 44, padding: 0, textAlign: "center", fontSize: 15, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  label: { flex: 1, fontSize: 14 },
  primary: { minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7 },
  file: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 },
});
