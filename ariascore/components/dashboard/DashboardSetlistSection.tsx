
import React, { memo } from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  DashboardSetlist,
} from "../../utils/dashboard/queries";

interface DashboardSetlistSectionProps {
  setlists: DashboardSetlist[];

  onOpenSetlist: (
    setlist: DashboardSetlist
  ) => void;

  onViewAll: () => void;
}

interface SetlistRowProps {
  setlist: DashboardSetlist;

  onOpen: (
    setlist: DashboardSetlist
  ) => void;
}

const SetlistRow = memo(({
  setlist,
  onOpen,
}: SetlistRowProps) => {
  const { colors } = useAppTheme();

  const countLabel =
    `${setlist.item_count} ${
      setlist.item_count === 1
        ? "score"
        : "scores"
    }`;

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => onOpen(setlist)}

      accessibilityRole="button"
      accessibilityLabel={
        `${setlist.name}, ${countLabel}`
      }

      style={styles.row}
    >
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
          name="list-outline"
          size={26}
          color={colors.accent}
        />
      </View>

      <View style={styles.rowDetails}>
        <Text
          numberOfLines={2}
          style={[
            styles.setlistName,
            {
              color: colors.text,
            },
          ]}
        >
          {setlist.name}
        </Text>

        <Text
          style={[
            styles.setlistSubtitle,
            {
              color: colors.secondaryText,
            },
          ]}
        >
          {countLabel}
        </Text>
      </View>

      <Ionicons
        name="chevron-forward"
        size={20}
        color={colors.secondaryText}
      />
    </TouchableOpacity>
  );
});

SetlistRow.displayName = "SetlistRow";

const DashboardSetlistSection = ({
  setlists,
  onOpenSetlist,
  onViewAll,
}: DashboardSetlistSectionProps) => {
  const { colors } = useAppTheme();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text
          style={[
            styles.sectionTitle,
            {
              color: colors.text,
            },
          ]}
        >
          Your Setlists
        </Text>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onViewAll}

          accessibilityRole="button"
          accessibilityLabel="View all setlists"

          style={styles.viewAllButton}
        >
          <Text
            style={[
              styles.viewAllText,
              {
                color: colors.accent,
              },
            ]}
          >
            View All
          </Text>

          <Ionicons
            name="chevron-forward"
            size={15}
            color={colors.accent}
          />
        </TouchableOpacity>
      </View>

      {setlists.length > 0 ? (
        <View style={styles.rows}>
          {setlists.map(setlist => (
            <SetlistRow
              key={setlist.id}
              setlist={setlist}
              onOpen={onOpenSetlist}
            />
          ))}
        </View>
      ) : (
        <View
          style={[
            styles.emptyContainer,
            {
              backgroundColor:
                colors.surface,

              borderColor:
                colors.separator,
            },
          ]}
        >
          <Text
            style={[
              styles.emptyText,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            Create setlists to organise scores
            for services, performances and practice.
          </Text>

          <TouchableOpacity
            onPress={onViewAll}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.emptyAction,
                {
                  color: colors.accent,
                },
              ]}
            >
              Open Setlists
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  sectionTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: "600",
  },

  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 36,
    gap: 4,
  },

  viewAllText: {
    fontSize: 14,
    fontWeight: "500",
  },

  rows: {
    gap: 4,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",

    minHeight: 76,

    paddingHorizontal: 4,
    paddingVertical: 10,

    borderRadius: 12,
    gap: 14,
  },

  iconContainer: {
    width: 52,
    height: 52,

    borderRadius: 12,

    alignItems: "center",
    justifyContent: "center",
  },

  rowDetails: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },

  setlistName: {
    fontSize: 16,
    fontWeight: "600",
  },

  setlistSubtitle: {
    fontSize: 13,
  },

  emptyContainer: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,

    padding: 18,
    gap: 12,
  },

  emptyText: {
    fontSize: 14,
    lineHeight: 21,
  },

  emptyAction: {
    fontSize: 14,
    fontWeight: "600",
  },
});

export default memo(DashboardSetlistSection);
