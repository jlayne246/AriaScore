
import React, { useState } from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

interface Props {
  notes?: string | null;
  onEdit: () => void;
}

export default function SetlistNotesSection({
  notes,
  onEdit,
}: Props) {
  const { colors } = useAppTheme();

  const [expanded, setExpanded] =
    useState(false);

  const hasNotes = !!notes?.trim();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.heading}
          onPress={() =>
            setExpanded(previous => !previous)
          }
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel="Performance notes"
        >
          <Ionicons
            name="document-text-outline"
            size={22}
            color={colors.accent}
          />

          <Text
            style={[
              styles.title,
              {
                color: colors.text,
              },
            ]}
          >
            Performance Notes
          </Text>

          <Ionicons
            name={
              expanded
                ? "chevron-up"
                : "chevron-down"
            }
            size={18}
            color={colors.secondaryText}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onEdit}
          style={styles.editButton}
          accessibilityRole="button"
          accessibilityLabel={
            hasNotes
              ? "Edit performance notes"
              : "Add performance notes"
          }
        >
          <Ionicons
            name={
              hasNotes
                ? "create-outline"
                : "add"
            }
            size={22}
            color={colors.accent}
          />
        </TouchableOpacity>
      </View>

      {expanded ? (
        <View
          style={[
            styles.body,
            {
              borderTopColor: colors.separator,
            },
          ]}
        >
          <Text
            selectable={hasNotes}
            style={[
              styles.notes,
              {
                color: hasNotes
                  ? colors.text
                  : colors.secondaryText,
              },
            ]}
          >
            {hasNotes
              ? notes
              : "No performance notes yet."}
          </Text>
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => setExpanded(true)}
          style={styles.previewContainer}
        >
          <Text
            numberOfLines={2}
            style={[
              styles.preview,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {hasNotes
              ? notes
              : "Add rehearsal reminders or performance instructions."}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
  },

  heading: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
  },

  editButton: {
    width: 40,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },

  body: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
    paddingVertical: 12,
  },

  notes: {
    fontSize: 15,
    lineHeight: 23,
  },

  previewContainer: {
    paddingBottom: 8,
    paddingTop: 2,
  },

  preview: {
    fontSize: 14,
    lineHeight: 20,
  },
});
