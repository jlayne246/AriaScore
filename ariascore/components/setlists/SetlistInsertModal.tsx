import React, { useMemo, useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import type { SetlistWithFolders } from "../../utils/setlists/types";
import SetlistDialog from "./SetlistDialog";

interface Props {
  folderId: number;
  folderName: string;
  setlists: SetlistWithFolders[];
  onCancel: () => void;
  onSave: (ids: number[]) => Promise<void>;
}

export default function SetlistInsertModal({ folderId, folderName, setlists, onCancel, onSave }: Props) {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const eligible = useMemo(() => setlists
    .filter(item => !item.folder_ids.includes(folderId))
    .sort((a, b) => a.name.localeCompare(b.name)), [setlists, folderId]);
  const visible = eligible.filter(item =>
    (item.name + " " + (item.description ?? "")).toLowerCase().includes(query.trim().toLowerCase()));
  const ids = selected.filter(id => eligible.some(item => item.id === id));

  return (
    <SetlistDialog
      title="Add Existing Setlists"
      description={`Select setlists to add to "${folderName}". Other folder memberships will be preserved.`}
      confirmLabel={ids.length ? `Add (${ids.length})` : "Add"}
      confirmDisabled={!ids.length}
      onCancel={onCancel}
      onConfirm={() => onSave(ids)}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search setlists"
        placeholderTextColor={colors.secondaryText}
        accessibilityLabel="Search setlists"
        style={{ color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12 }}
      />
      {visible.length === 0 && (
        <Text style={{ color: colors.secondaryText }}>
          {eligible.length === 0 ? "No additional setlists available." : "No matching setlists."}
        </Text>
      )}
      {visible.map(item => {
        const checked = ids.includes(item.id);
        return (
          <TouchableOpacity
            key={item.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => setSelected(previous => previous.includes(item.id)
              ? previous.filter(id => id !== item.id)
              : [...previous, item.id])}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}
          >
            <Ionicons name={checked ? "checkbox" : "square-outline"} size={24} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 16 }}>{item.name}</Text>
              <Text style={{ color: colors.secondaryText }}>{item.item_count} scores</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </SetlistDialog>
  );
}
