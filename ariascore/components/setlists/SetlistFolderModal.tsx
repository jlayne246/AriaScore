
import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  StyleSheet,
} from "react-native";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import SetlistDialog from "./SetlistDialog";

interface Props {
  mode: "create" | "rename";

  initialName?: string;
  parentName?: string;

  onCancel: () => void;

  onSave: (
    name: string
  ) => void | Promise<void>;
}

export default function SetlistFolderModal({
  mode,
  initialName = "",
  parentName,

  onCancel,
  onSave,
}: Props) {
  const { colors } = useAppTheme();

  const [name, setName] = useState(initialName);

  const creating = mode === "create";

  return (
    <SetlistDialog
      title={
        creating
          ? "New Folder"
          : "Rename Folder"
      }
      description={
        creating && parentName
          ? `Create a folder inside ${parentName}.`
          : undefined
      }
      confirmLabel={
        creating ? "Create" : "Rename"
      }
      confirmDisabled={
        !name.trim() ||
        (!creating &&
          name.trim() === initialName)
      }
      onCancel={onCancel}
      onConfirm={() => onSave(name.trim())}
    >
      <View style={styles.field}>
        <Text
          style={[
            styles.label,
            { color: colors.text },
          ]}
        >
          Folder name
        </Text>

        <TextInput
          autoFocus
          selectTextOnFocus={!creating}
          value={name}
          onChangeText={setName}
          placeholder="Folder name"
          placeholderTextColor={
            colors.tertiaryText
          }
          cursorColor={colors.accent}
          selectionColor={colors.accent}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />
      </View>
    </SetlistDialog>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 8,
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
  },

  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
});
