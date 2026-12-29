import React, { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";

interface Props {
  mode: "assign" | "rename";
  current: string | null;
  names: string[];
  onClose: () => void;
  onSave: (name: string | null) => Promise<void>;
}

export default function SetlistSectionModal({ mode, current, names, onClose, onSave }: Props) {
  const { colors } = useAppTheme();
  const [name, setName] = useState(mode === "rename" ? current ?? "" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (value: string | null) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await onSave(value); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update section."); }
    finally { setBusy(false); }
  };
  const choice = (label: string, value: string | null) => (
    <TouchableOpacity key={value ?? "__none"} style={[styles.choice, { borderColor: colors.separator }]} disabled={busy}
      onPress={() => void save(value)} accessibilityRole="button" accessibilityState={{ selected: current === value }}>
      <Text style={{ color: colors.text, flex: 1, fontSize: 16 }}>{label}</Text>
      {current === value && <Ionicons name="checkmark" size={20} color={colors.accent} />}
    </TouchableOpacity>
  );
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => { if (!busy) onClose(); }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <View style={[styles.panel, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={{ color: colors.text, fontSize: 20, fontWeight: "700", flex: 1 }}>{mode === "rename" ? "Edit section" : "Move to section"}</Text>
            <TouchableOpacity accessibilityLabel="Close section editor" accessibilityRole="button" disabled={busy} onPress={onClose} style={styles.icon}><Ionicons name="close" size={24} color={colors.accent} /></TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
            {mode === "assign" && <>
              {choice("No section", null)}
              {names.map(n => choice(n, n))}
            </>}
            <Text style={{ color: colors.secondaryText, marginTop: 8 }}>{mode === "rename" ? "Section name" : "Create a new section"}</Text>
            <TextInput value={name} onChangeText={setName} maxLength={100} editable={!busy} placeholder="e.g. Before the Service" placeholderTextColor={colors.secondaryText}
              style={[styles.input, { color: colors.text, borderColor: colors.separator }]} />
            {!!error && <Text style={{ color: colors.danger }}>{error}</Text>}
            <TouchableOpacity accessibilityRole="button" disabled={busy || !name.trim()} onPress={() => void save(name.trim())}
              style={[styles.primary, { backgroundColor: colors.accent, opacity: busy || !name.trim() ? 0.5 : 1 }]}>
              <Text style={{ color: colors.onAccent, fontWeight: "600" }}>{mode === "rename" ? "Save name" : "Create section"}</Text>
            </TouchableOpacity>
            {mode === "rename" && <TouchableOpacity disabled={busy} accessibilityRole="button" onPress={() => void save(null)} style={styles.primary}>
              <Text style={{ color: colors.danger, fontWeight: "600" }}>Remove section (keep scores)</Text>
            </TouchableOpacity>}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.48)", justifyContent: "center", padding: 20 },
  panel: { width: "100%", maxWidth: 480, alignSelf: "center", borderRadius: 18, padding: 16, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  choice: { flexDirection: "row", alignItems: "center", padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, minHeight: 48 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16, minHeight: 48 },
  primary: { minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 10, padding: 10 },
});
