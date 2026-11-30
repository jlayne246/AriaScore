
import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  Switch,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistWithFolders,
  DuplicateSetlistOptions,
} from "../../utils/setlists/types";

import SetlistDialog from "./SetlistDialog";

interface Props {
  setlist: SetlistWithFolders;
  suggestedName: string;

  onCancel: () => void;

  onDuplicate: (
    options: DuplicateSetlistOptions
  ) => void | Promise<void>;
}

export default function SetlistDuplicateModal({
  setlist,
  suggestedName,

  onCancel,
  onDuplicate,
}: Props) {
  const { colors } = useAppTheme();

  const [name, setName] =
    useState(suggestedName);

  const [
    copyReaderSettings,
    setCopyReaderSettings,
  ] = useState(true);

  const [
    copyFolderMemberships,
    setCopyFolderMemberships,
  ] = useState(
    setlist.folder_ids.length > 0
  );

  const hasFolders =
    setlist.folder_ids.length > 0;

  return (
    <SetlistDialog
      title="Duplicate Setlist"
      description={
        `Create an independent copy of "${setlist.name}".`
      }
      confirmLabel="Duplicate"
      confirmDisabled={!name.trim()}
      onCancel={onCancel}
      onConfirm={() =>
        onDuplicate({
          name: name.trim(),
          copyReaderSettings,
          copyFolderMemberships,
        })
      }
    >
      <View style={styles.field}>
        <Text
          style={[
            styles.label,
            { color: colors.text },
          ]}
        >
          Setlist name
        </Text>

        <TextInput
          autoFocus
          selectTextOnFocus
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

      <View
        style={[
          styles.summary,
          {
            backgroundColor:
              colors.surfaceSecondary,
          },
        ]}
      >
        <Ionicons
          name="list-outline"
          size={28}
          color={colors.accent}
        />

        <View style={{ flex: 1, gap: 4 }}>
          <Text
            style={{
              fontSize: 15,
              fontWeight: "600",
              color: colors.text,
            }}
          >
            {setlist.item_count}{" "}
            {setlist.item_count === 1
              ? "entry"
              : "entries"}
            {" · "}
            {setlist.total_pages}{" "}
            {setlist.total_pages === 1
              ? "page"
              : "pages"}
          </Text>

          <Text
            style={{
              color: colors.secondaryText,
              fontSize: 13,
            }}
          >
            Includes excerpts and performance order
          </Text>
        </View>
      </View>

      <View style={styles.option}>
        <View style={styles.optionDetails}>
          <Text
            style={[
              styles.label,
              { color: colors.text },
            ]}
          >
            Copy Reader settings
          </Text>

          <Text
            style={[
              styles.optionDescription,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            Retain per-setlist Reader preferences.
          </Text>
        </View>

        <Switch
          value={copyReaderSettings}
          onValueChange={setCopyReaderSettings}
          thumbColor={
            copyReaderSettings
              ? colors.accent
              : colors.thumbInactive
          }
          trackColor={{
            false: colors.trackInactive,
            true: colors.trackActive,
          }}
        />
      </View>

      <View
        style={[
          styles.option,
          {
            opacity: hasFolders ? 1 : 0.5,
          },
        ]}
      >
        <View style={styles.optionDetails}>
          <Text
            style={[
              styles.label,
              { color: colors.text },
            ]}
          >
            Copy folder memberships
          </Text>

          <Text
            style={[
              styles.optionDescription,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {hasFolders
              ? "Place the duplicate in the same folders."
              : "The original setlist is unfiled."}
          </Text>
        </View>

        <Switch
          disabled={!hasFolders}
          value={copyFolderMemberships}
          onValueChange={
            setCopyFolderMemberships
          }
          thumbColor={
            copyFolderMemberships
              ? colors.accent
              : colors.thumbInactive
          }
          trackColor={{
            false: colors.trackInactive,
            true: colors.trackActive,
          }}
        />
      </View>

      <Text
        style={{
          fontSize: 13,
          lineHeight: 20,
          color: colors.secondaryText,
        }}
      >
        The duplicate shares the original Library
        scores. Reading progress and opening history
        will not be copied.
      </Text>
    </SetlistDialog>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 8,
  },

  label: {
    fontSize: 15,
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

  summary: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    gap: 12,
  },

  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },

  optionDetails: {
    flex: 1,
    gap: 4,
  },

  optionDescription: {
    fontSize: 13,
    lineHeight: 19,
  },
});
