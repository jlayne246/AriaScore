
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import SetlistNotesSection from "./SetlistNotesSection";

interface Props {
  description?: string | null;
  notes?: string | null;

  entryCount: number;
  totalPages: number;

  onOpen: () => void;
  onEditNotes: () => void;
  onAddScores: () => void;
  onAddSection: () => void;
}

export default function SetlistDetailOverview({
  description,
  notes,

  entryCount,
  totalPages,

  onOpen,
  onEditNotes,
  onAddScores,
  onAddSection,
}: Props) {
  const { colors } = useAppTheme();

  const disabled = entryCount === 0;

  return (
    <View style={styles.container}>
      {!!description?.trim() && (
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
      )}

      <View style={styles.stats}>
        {[
          `${entryCount} ${
            entryCount === 1
              ? "entry"
              : "entries"
          }`,

          `${totalPages} ${
            totalPages === 1
              ? "page"
              : "pages"
          }`,
        ].map(label => (
          <View
            key={label}
            style={[
              styles.chip,
              {
                backgroundColor:
                  colors.surfaceSecondary,
              },
            ]}
          >
            <Text
              style={[
                styles.chipLabel,
                {
                  color: colors.secondaryText,
                },
              ]}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      <TouchableOpacity
        disabled={disabled}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel="Open setlist"
        style={[
          styles.openButton,
          {
            backgroundColor: colors.accent,
            opacity: disabled ? 0.4 : 1,
          },
        ]}
      >
        <Ionicons
          name="play"
          size={22}
          color={colors.onAccent}
        />

        <Text
          style={[
            styles.openLabel,
            {
              color: colors.onAccent,
            },
          ]}
        >
          Open Setlist
        </Text>
      </TouchableOpacity>

      <SetlistNotesSection
        notes={notes}
        onEdit={onEditNotes}
      />

      <View style={styles.sectionHeader}>
        <Text
          style={[
            styles.sectionTitle,
            {
              color: colors.text,
            },
          ]}
        >
          Performance Order
        </Text>

        <View style={styles.headerActions}>
        <TouchableOpacity
          onPress={onAddSection}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Add section"
          accessibilityState={{ disabled }}
          style={[styles.addButton, { opacity: disabled ? 0.4 : 1 }]}
        >
          <Ionicons name="albums-outline" size={20} color={colors.accent} />
          <Text style={[styles.addLabel, { color: colors.accent }]}>Add Section</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onAddScores}
          accessibilityRole="button"
          accessibilityLabel="Add scores"
          style={styles.addButton}
        >
          <Ionicons
            name="add"
            size={22}
            color={colors.accent}
          />

          <Text
            style={[
              styles.addLabel,
              {
                color: colors.accent,
              },
            ]}
          >
            Add Scores
          </Text>
        </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 10,
    gap: 16,
  },

  description: {
    fontSize: 17,
    lineHeight: 24,
  },

  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  chip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },

  chipLabel: {
    fontSize: 13,
    fontWeight: "500",
  },

  openButton: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  openLabel: {
    fontSize: 16,
    fontWeight: "600",
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 0,
  },

  sectionTitle: {
    flexGrow: 1,
    flexShrink: 0,
    fontSize: 18,
    fontWeight: "600",
  },

  headerActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", marginLeft: "auto", columnGap: 14 },

  addButton: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    gap: 4,
  },

  addLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
});
