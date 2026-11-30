import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAppTheme } from "../../../utils/theme/useAppTheme";
import type { AnnotationObject, AnnotationTool } from "./types";

interface Props {
  tool: AnnotationTool;
  toolMenu: React.ReactNode;
  selectedToolMenu?: React.ReactNode;
  onUndo: () => void;
  onRedo: () => void;
  onDone: () => void;
  onCancel?: () => void;
  canUndo: boolean;
  canRedo: boolean;
  selected?: AnnotationObject;
  onDeleteSelected?: () => void;
  pendingLink?: boolean;
  onFinishPageLink?: () => void;
  onCancelLink?: () => void;
  page?: number;
  totalPages?: number;
}

type Icon = keyof typeof MaterialCommunityIcons.glyphMap;

export function AnnotationToolbar({
  tool, toolMenu, selectedToolMenu, onUndo, onRedo, onDone, onCancel, canUndo, canRedo,
  selected, onDeleteSelected, pendingLink, onFinishPageLink, onCancelLink, page, totalPages,
}: Props) {
  const { colors } = useAppTheme();

  const button = (icon: Icon, label: string, onPress: () => void, disabled = false, accent = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} style={styles.button}>
      <MaterialCommunityIcons name={icon} size={23}
        color={disabled ? colors.disabledText : accent ? colors.accent : colors.secondaryText} />
    </Pressable>
  );

  const text = { color: colors.text };
  const rowBorder = { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth };
  return (
    <View>
      <View style={[styles.header, rowBorder, { backgroundColor: colors.readerChrome }]}>
        {onCancel && button("close", "Cancel annotation edits", onCancel, false, true)}
        {button("undo", "Undo", onUndo, !canUndo, true)}
        {button("redo", "Redo", onRedo, !canRedo, true)}
        <View style={styles.spacer} />
        {!!page && !!totalPages && <View pointerEvents="none" style={styles.headerTitle}>
          <Text style={[styles.headerLabel, text]}>Annotating</Text>
          <Text style={{ color: colors.secondaryText }}>Page {page} of {totalPages}</Text>
        </View>}
        {toolMenu}
        {button("check", "Save annotations", onDone, false, true)}
      </View>
      {selected && <View style={[styles.status, { backgroundColor: colors.readerChrome }]}>
        <Text style={[styles.toolLabel, text]}>Selected {selected.type}</Text>
        {selectedToolMenu}
        {button("trash-can-outline", "Delete selected annotation", () => onDeleteSelected?.())}
      </View>}
      {tool === "link" && (pendingLink || !selected) && <View style={[styles.status, { backgroundColor: colors.readerChrome }]}>
        {pendingLink ? <><Pressable onPress={onFinishPageLink} style={styles.toolLabel} accessibilityRole="button">
          <Text style={text}>Tap the destination, or link to this page</Text>
        </Pressable>
        {button("close", "Cancel unfinished link", () => onCancelLink?.())}</> :
          <Text style={[styles.linkHint, { color: colors.secondaryText }]}>Tap the score to place the link source</Text>}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4, minHeight: 60 },
  headerTitle: { position: "absolute", left: 128, right: 112, alignItems: "center", gap: 2 },
  headerLabel: { fontSize: 16, fontWeight: "700" },
  spacer: { flex: 1 },
  button: { width: 43, height: 46, alignItems: "center", justifyContent: "center" },
  toolLabel: { flex: 1, fontSize: 15 },
  status: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10 },
  linkHint: { paddingVertical: 8 },
});
