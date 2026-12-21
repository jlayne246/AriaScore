import {GuideTarget} from "../ScreenGuide";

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
}

export default function SetlistDetailOverview({
  description,
  notes,

  entryCount,
  totalPages,

  onOpen,
  onEditNotes,
  onAddScores,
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

      <GuideTarget name="perform"><TouchableOpacity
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
      </TouchableOpacity></GuideTarget>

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

        <GuideTarget name="addScores"><TouchableOpacity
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
        </TouchableOpacity></GuideTarget>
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
    gap: 8,
  },

  sectionTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "600",
  },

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
