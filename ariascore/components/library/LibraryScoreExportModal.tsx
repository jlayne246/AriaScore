import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { MusicItemWithAllData } from "../../types";
import { getScoreTitle, getScoreAttribution } from "../../utils/library/attribution";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import AriaScorePdfRenderer from "../../native/AriaScorePdfRenderer";
import { loadVisibleAnnotations } from "../../src/services/annotations/annotationRepository";
import type { Annotation } from "../../src/services/annotations/types";
import ScoreExportFlow, { type ExportStage } from "../reader/ScoreExportFlow";

export default function LibraryScoreExportModal({ item, onClose }: { item: MusicItemWithAllData; onClose: () => void }) {
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const [stage, setStage] = useState<ExportStage>("format");
  const [format, setFormat] = useState<"pdf" | "annotated">("pdf");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [pages, setPages] = useState(0);
  const [thumbnail, setThumbnail] = useState<string>();
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [error, setError] = useState<string>();
  const creator = getScoreAttribution(item);
  const uri = item.uri;
  const id = item.id;
  useEffect(() => {
    let active = true;
    if (!uri || id == null) { setError("Score unavailable."); return; }
    void AriaScorePdfRenderer.getPageCount(uri).then(count => {
      if (active) { if (count > 0) setPages(count); else setError("The PDF has no pages."); }
    }).catch(() => { if (active) setError("Unable to open this score."); });
    void AriaScorePdfRenderer.renderPage({ pdfPath: uri, page: 1, width: 220, height: 300 }).then(result => {
      if (active) setThumbnail(result.uri);
    }).catch(() => {});
    void loadVisibleAnnotations(id).then(items => { if (active) setAnnotations(items); }).catch(() => {});
    return () => { active = false; };
  }, [uri, id]);
  const close = () => { if (!lock.current) onClose(); };
  const back = () => {
    if (lock.current) return;
    if (stage === "destination") setStage("options");
    else if (stage === "options") setStage("format");
    else close();
  };
  const heading = stage === "format" ? "Export Score" : stage === "complete" ? "Export Complete" : (stage === "destination" ? "Export " : "") + (format === "annotated" ? "Annotated PDF" : "PDF");
  return <Modal visible transparent animationType="fade" onRequestClose={back} supportedOrientations={["portrait","portrait-upside-down","landscape-left","landscape-right"]}>
    <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} disabled={busy} accessible={false} importantForAccessibility="no" />
      <View accessibilityViewIsModal style={[styles.panel, { width: Math.min(width - 32, 420), maxHeight: height - 64, backgroundColor: colors.elevated }]}>
        <View style={[styles.header, { borderBottomColor: colors.separator }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy} onPress={back} style={styles.headerButton}>
            {stage !== "format" && stage !== "complete" && <Ionicons name="chevron-back" size={23} color={colors.accent} />}
          </Pressable>
          <Text style={{ flex: 1, textAlign: "center", fontSize: 18, fontWeight: "700", color: colors.text }}>{heading}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close export" disabled={busy} onPress={close} style={styles.headerButton}>
            <Ionicons name="close" size={23} color={colors.accent} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12 }}>
          {error ? <Text style={{ padding: 16, color: colors.danger }}>{error}</Text> :
            pages > 0 && uri && id != null ? <ScoreExportFlow uri={uri} title={getScoreTitle(item)} attribution={creator.isUnknown ? undefined : creator.displayName} totalPages={pages} musicId={id}
              format={format} onFormatChange={setFormat} thumbnailUri={thumbnail} annotations={annotations}
              currentPage={1} minimumPage={1} maximumPage={pages} allowCurrentPage={false}
              stage={stage} onStageChange={setStage} lockRef={lock} onBusyChange={setBusy} onExit={close} /> :
              <ActivityIndicator style={{ margin: 24 }} color={colors.accent} />}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  panel: { borderRadius: 14, overflow: "hidden", elevation: 10 },
  header: { flexDirection: "row", alignItems: "center", padding: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
