
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistLocation,
} from "../../utils/setlists/types";

interface Props {
  location: SetlistLocation;

  searching?: boolean;

  onCreateSetlist: () => void;
  onCreateFolder?: () => void;
  onAddExisting?: () => void;
  onClearSearch?: () => void;
}

export default function SetlistsEmptyState({
  location,
  searching = false,

  onCreateSetlist,
  onCreateFolder,
  onAddExisting,
  onClearSearch,
}: Props) {
  const { colors } = useAppTheme();

  const inFolder = location.type === "folder";

  const title = searching
    ? "No matching results"
    : inFolder
      ? "This folder is empty"
      : "No setlists yet";

  const description = searching
    ? "Try a different folder or setlist name."
    : inFolder
      ? "Create a setlist or subfolder, or organise an existing setlist into this folder."
      : "Organise your music into collections for rehearsals, services and performances.";

  const icon: keyof typeof Ionicons.glyphMap =
    searching
      ? "search-outline"
      : inFolder
        ? "folder-open-outline"
        : "list-outline";

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor:
              colors.surfaceSecondary,
          },
        ]}
      >
        <Ionicons
          name={icon}
          size={36}
          color={colors.secondaryText}
        />
      </View>

      <Text
        style={[
          styles.title,
          {
            color: colors.text,
          },
        ]}
      >
        {title}
      </Text>

      <Text
        style={[
          styles.description,
          {
            color: colors.secondaryText,
          },
        ]}
      >
        {description}
      </Text>

      <View style={styles.actions}>
        {searching ? (
          onClearSearch && (
            <TouchableOpacity
              onPress={onClearSearch}
              style={[
                styles.secondaryButton,
                { borderColor: colors.border },
              ]}
            >
              <Text
                style={[
                  styles.buttonLabel,
                  { color: colors.accent },
                ]}
              >
                Clear Search
              </Text>
            </TouchableOpacity>
          )
        ) : (
          <>
            <TouchableOpacity
              onPress={onCreateSetlist}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: colors.accent,
                },
              ]}
            >
              <Ionicons
                name="add"
                size={20}
                color={colors.onAccent}
              />

              <Text
                style={[
                  styles.buttonLabel,
                  {
                    color: colors.onAccent,
                  },
                ]}
              >
                New Setlist
              </Text>
            </TouchableOpacity>

            {inFolder && onAddExisting && (
              <TouchableOpacity
                onPress={onAddExisting}
                style={[styles.secondaryButton, { borderColor: colors.border }]}
              >
                <Ionicons name="list-outline" size={18} color={colors.accent} />
                <Text style={[styles.buttonLabel, { color: colors.accent }]}>
                  Add Existing Setlists
                </Text>
              </TouchableOpacity>
            )}

            {onCreateFolder &&
              location.type !== "all" && (
                <TouchableOpacity
                  onPress={onCreateFolder}
                  style={[
                    styles.secondaryButton,
                    {
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="folder-outline"
                    size={18}
                    color={colors.accent}
                  />

                  <Text
                    style={[
                      styles.buttonLabel,
                      { color: colors.accent },
                    ]}
                  >
                    New Folder
                  </Text>
                </TouchableOpacity>
              )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 48,
  },

  iconContainer: {
    width: 76,
    height: 76,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  title: {
    fontSize: 19,
    fontWeight: "600",
    textAlign: "center",
  },

  description: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    marginTop: 8,
    maxWidth: 360,
  },

  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
    marginTop: 24,
  },

  primaryButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },

  secondaryButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },

  buttonLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
});
