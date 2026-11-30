
import React, { useState } from "react";

import {
  TextInput,
  Text,
  StyleSheet,
} from "react-native";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import SetlistDialog from "./SetlistDialog";

interface Props {
  title?: string;
  description?: string;
  initialNotes?: string | null;

  onCancel: () => void;

  onSave: (
    notes: string | null
  ) => void | Promise<void>;
}

export default function SetlistNotesModal({
  title = "Performance Notes",
  description,
  initialNotes,

  onCancel,
  onSave,
}: Props) {
  const { colors } = useAppTheme();

  const [notes, setNotes] = useState(
    initialNotes ?? ""
  );

  const normalisedNotes =
    notes.trim() || null;

  const unchanged =
    normalisedNotes ===
    (initialNotes?.trim() || null);

  return (
    <SetlistDialog
      title={title}
      description={description}
      confirmLabel="Save"
      confirmDisabled={unchanged}
      onCancel={onCancel}
      onConfirm={() =>
        onSave(normalisedNotes)
      }
    >
      <TextInput
        autoFocus
        multiline

        value={notes}
        onChangeText={setNotes}

        placeholder="Enter performance instructions, reminders or notes..."
        placeholderTextColor={
          colors.tertiaryText
        }

        selectionColor={colors.accent}
        cursorColor={colors.accent}

        accessibilityLabel="Performance notes"

        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      />

      <Text
        style={[
          styles.caption,
          {
            color: colors.secondaryText,
          },
        ]}
      >
        Notes are specific to this setlist
        and do not modify your Library scores.
      </Text>
    </SetlistDialog>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 200,
    maxHeight: 340,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    lineHeight: 24,
    textAlignVertical: "top",
  },

  caption: {
    fontSize: 13,
    lineHeight: 20,
  },
});
