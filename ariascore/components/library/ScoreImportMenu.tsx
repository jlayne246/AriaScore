import React, { useRef } from "react";
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Menu, MenuTrigger, MenuOptions, MenuOption, renderers } from "react-native-popup-menu";
import { useAppTheme } from "../../utils/theme/useAppTheme";

export type ScoreImportAction = "pdf" | "photos" | "camera";
type IconName = React.ComponentProps<typeof Ionicons>["name"];
const options: { action: ScoreImportAction; icon: IconName; label: string }[] = [
  { action: "pdf", icon: "document-outline", label: "Import PDF" },
  { action: "photos", icon: "images-outline", label: "Import photos" },
  { action: "camera", icon: "scan-outline", label: "Scan music" },
];

/** Use the same popover renderer, sizing and menu rows as DashboardMenu. */
export default function ScoreImportMenu({ onSelect, disabled = false, variant = "icon" }: {
  onSelect: (action: ScoreImportAction) => void;
  disabled?: boolean;
  variant?: "icon" | "primary" | "secondary";
}) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const pending = useRef<ScoreImportAction | null>(null);
  const primary = variant === "primary", iconOnly = variant === "icon";
  const tint = primary ? colors.onAccent : colors.accent;
  return <Menu renderer={renderers.Popover}
    rendererProps={{ placement: "bottom", anchorStyle: { backgroundColor: colors.elevated } }}
    onSelect={(action: ScoreImportAction) => { pending.current = action; }}
    onClose={() => {
      const action = pending.current;
      pending.current = null;
      if (action) requestAnimationFrame(() => onSelect(action));
    }}>
    <MenuTrigger disabled={disabled} customStyles={{
      TriggerTouchableComponent: TouchableOpacity,
      triggerTouchable: { accessibilityRole: "button", accessibilityLabel: "Add score", accessibilityState: { disabled }, disabled },
      triggerWrapper: [iconOnly ? styles.trigger : styles.button, {
        opacity: disabled ? 0.45 : 1,
        backgroundColor: iconOnly ? "transparent" : primary ? colors.accent : colors.selectedBackground,
      }],
    }}>
      <Ionicons name="add-outline" size={iconOnly ? 28 : 22} color={tint} />
      {!iconOnly && <Text style={{ color: tint, fontSize: 15, fontWeight: "600" }}>Import a Score</Text>}
    </MenuTrigger>
    <MenuOptions customStyles={{ optionsContainer: {
      width: Math.min(280, width - 24), backgroundColor: colors.elevated, borderRadius: 14, paddingVertical: 6,
    } }}>
      {options.map(option => <MenuOption key={option.action} value={option.action} customStyles={{ optionWrapper: { padding: 0 } }}>
        <View style={styles.row}>
          <Ionicons name={option.icon} size={22} color={colors.accent} />
          <Text style={[styles.label, { color: colors.text }]}>{option.label}</Text>
        </View>
      </MenuOption>)}
    </MenuOptions>
  </Menu>;
}
const styles = StyleSheet.create({
  trigger: { width: 42, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  button: { minHeight: 48, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 6 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  label: { flex: 1, fontSize: 15, fontWeight: "500" },
});
