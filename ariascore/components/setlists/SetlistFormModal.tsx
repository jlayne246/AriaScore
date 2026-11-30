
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
  mode: "create" | "edit";

  initialName?: string;
  initialDescription?: string | null;

  folderName?: string;

  onCancel: () => void;

  onSave: (
    name: string,
    description: string
  ) => void | Promise<void>;
}

export default function SetlistFormModal({
  mode,

  initialName = "",
  initialDescription = "",

  folderName,

  onCancel,
  onSave,
}: Props) {
  const { colors } = useAppTheme();

  const [name, setName] = useState(initialName);

  const [description, setDescription] =
    useState(initialDescription ?? "");

  const creating = mode === "create";

  return (
    <SetlistDialog
      title={
        creating
          ? "New Setlist"
          : "Edit Setlist"
      }
      description={
        creating && folderName
          ? `Create a setlist in ${folderName}.`
          : undefined
      }
      confirmLabel={
        creating ? "Create" : "Save"
      }
      confirmDisabled={!name.trim()}
      onCancel={onCancel}
      onConfirm={() =>
        onSave(
          name.trim(),
          description.trim()
        )
      }
    >
      <View style={styles.field}>
        <Text
          style={[
            styles.label,
            { color: colors.text },
          ]}
        >
          Name
        </Text>

        <TextInput
          autoFocus
          value={name}
          onChangeText={setName}
          placeholder="Setlist name"
          placeholderTextColor={
            colors.tertiaryText
          }
          cursorColor={colors.accent}
          selectionColor={colors.accent}
          style={[
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text
          style={[
            styles.label,
            { color: colors.text },
          ]}
        >
          Description
        </Text>

        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Optional description"
          placeholderTextColor={
            colors.tertiaryText
          }
          cursorColor={colors.accent}
          selectionColor={colors.accent}
          multiline
          style={[
            styles.input,
            styles.description,
            {
              color: colors.text,
              backgroundColor: colors.surface,
              borderColor: colors.border,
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
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },

  description: {
    minHeight: 100,
    textAlignVertical: "top",
  },
});
