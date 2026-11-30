
import React, {
  memo,
  useCallback,
} from "react";

import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  MusicItemWithAllData,
} from "../../types";

import DashboardScoreCard, {
  DASHBOARD_SCORE_CARD_WIDTH,
} from "./DashboardScoreCard";

interface DashboardScoreSectionProps {
  title: string;

  items: MusicItemWithAllData[];

  onOpenScore: (
    item: MusicItemWithAllData
  ) => void;

  onViewAll: () => void;

  emptyMessage?: string;

  showFavouriteIndicator?: boolean;
}

const CARD_GAP = 12;

const CARD_STRIDE =
  DASHBOARD_SCORE_CARD_WIDTH + CARD_GAP;

const ItemSeparator = () => (
  <View style={styles.separator} />
);

const DashboardScoreSection = ({
  title,
  items,
  onOpenScore,
  onViewAll,
  emptyMessage = "No scores to display.",
  showFavouriteIndicator = false,
}: DashboardScoreSectionProps) => {
  const { colors } = useAppTheme();

  const renderItem = useCallback(
    ({
      item,
    }: {
      item: MusicItemWithAllData;
    }) => (
      <DashboardScoreCard
        item={item}
        onOpen={onOpenScore}
        showFavouriteIndicator={
          showFavouriteIndicator
        }
      />
    ),
    [
      onOpenScore,
      showFavouriteIndicator,
    ]
  );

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
          {title}
        </Text>

        {items.length > 0 && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onViewAll}

            accessibilityRole="button"
            accessibilityLabel={
              `View all ${title.toLowerCase()}`
            }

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
        )}
      </View>

      {items.length > 0 ? (
        <FlatList
          horizontal

          data={items}
          renderItem={renderItem}

          keyExtractor={(item) =>
            item.id?.toString() ??
            item.uri
          }

          ItemSeparatorComponent={
            ItemSeparator
          }

          showsHorizontalScrollIndicator={
            false
          }

          initialNumToRender={6}
          maxToRenderPerBatch={4}
          windowSize={5}

          getItemLayout={(_, index) => ({
            length:
              DASHBOARD_SCORE_CARD_WIDTH,

            offset:
              CARD_STRIDE * index,

            index,
          })}

          contentContainerStyle={
            styles.listContent
          }
        />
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
                color:
                  colors.secondaryText,
              },
            ]}
          >
            {emptyMessage}
          </Text>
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

  separator: {
    width: CARD_GAP,
  },

  listContent: {
    paddingBottom: 4,
  },

  emptyContainer: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth:
      StyleSheet.hairlineWidth,

    paddingHorizontal: 18,
    paddingVertical: 16,

    justifyContent: "center",
  },

  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
});

export default memo(DashboardScoreSection);
