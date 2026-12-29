import React, { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";

interface Props {
  mode: "assign" | "rename" | "create";
  entries?: {id: number; title: string; section: string | null}[];
  current: string | null;
  names: string[];
  onClose: () => void;
  onSave: (name: string | null, entryIds?: number[]) => Promise<void>;
}

export default function SetlistSectionModal({ mode, current, names, entries = [], onClose, onSave }: Props) {
  const { colors } = useAppTheme();
  const [name, setName] = useState(mode === "rename" ? current ?? "" : "");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const canSave = !!name.trim() && (mode !== "create" || selected.size > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (value: string | null) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await onSave(value, mode === "create" ? [...selected] : undefined); }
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
            <Text style={{ color: colors.text, fontSize: 20, fontWeight: "700", flex: 1 }}>{mode === "rename" ? "Edit Section" : mode === "create" ? "Add Section" : "Move to Section"}</Text>
            <TouchableOpacity accessibilityLabel="Close section editor" accessibilityRole="button" disabled={busy} onPress={onClose} style={styles.icon}><Ionicons name="close" size={24} color={colors.accent} /></TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1, maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
            {mode === "assign" && <>
              {choice("No section", null)}
              {names.map(n => choice(n, n))}
            </>}
            <Text style={{ color: colors.secondaryText, marginTop: 8 }}>{mode === "rename" ? "Section name" : "Create a new section"}</Text>
            <TextInput value={name} onChangeText={setName} maxLength={100} editable={!busy} placeholder="e.g. Before the Service" placeholderTextColor={colors.secondaryText}
              style={[styles.input, { color: colors.text, borderColor: colors.separator }]} />
            {mode === "create" && <>
              <Text style={{ color: colors.secondaryText, marginTop: 8 }}>Select scores for this section</Text>
              {entries.map((entry, index) => (
                <TouchableOpacity key={entry.id} disabled={busy} accessibilityRole="checkbox" accessibilityState={{ checked: selected.has(entry.id) }}
                  onPress={() => setSelected(previous => { const next = new Set(previous); if (next.has(entry.id)) next.delete(entry.id); else next.add(entry.id); return next; })}
                  style={[styles.choice, { borderColor: colors.separator }]}>
                  <Ionicons name={selected.has(entry.id) ? "checkbox" : "square-outline"} size={22} color={selected.has(entry.id) ? colors.accent : colors.secondaryText} />
                  <View style={{flex: 1, marginLeft: 10}}>
                    <Text style={{color: colors.text, fontSize: 15}}>{index + 1}. {entry.title}</Text>
                    {!!entry.section && <Text style={{color: colors.secondaryText, fontSize: 12}}>{entry.section}</Text>}
                  </View>
                </TouchableOpacity>
              ))}
            </>}
          </ScrollView>
            {!!error && <Text style={{ color: colors.danger }}>{error}</Text>}
            <TouchableOpacity accessibilityRole="button" disabled={busy || !canSave} onPress={() => void save(name.trim())}
              style={[styles.primary, { backgroundColor: colors.accent, opacity: busy || !canSave ? 0.5 : 1 }]}>
              <Text style={{ color: colors.onAccent, fontWeight: "600" }}>{mode === "rename" ? "Save Name" : mode === "create" && selected.size ? `Create Section (${selected.size})` : "Create Section"}</Text>
            </TouchableOpacity>
            {mode === "rename" && <TouchableOpacity disabled={busy} accessibilityRole="button" onPress={() => void save(null)} style={styles.primary}>
              <Text style={{ color: colors.danger, fontWeight: "600" }}>Remove section (keep scores)</Text>
            </TouchableOpacity>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.48)", justifyContent: "center", padding: 20 },
  panel: { width: "100%", maxWidth: 480, maxHeight: "90%", alignSelf: "center", borderRadius: 18, padding: 16, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  choice: { flexDirection: "row", alignItems: "center", padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, minHeight: 48 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16, minHeight: 48 },
  primary: { minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 10, padding: 10 },
});
