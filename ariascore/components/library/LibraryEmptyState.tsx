
import React from "react";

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
  LibraryCollection,
} from "../../utils/library/types";

type IconName =
  React.ComponentProps<typeof Ionicons>["name"];

interface LibraryEmptyStateProps {
  collection: LibraryCollection;

  totalScores: number;

  searchQuery?: string;

  hasFilters?: boolean;

  hasBrowseSelection?: boolean;

  onImport?: () => void;
  importMenu?: React.ReactNode;

  onClearSearch?: () => void;

  onClearFilters?: () => void;

  onClearBrowse?: () => void;

  onResetView?: () => void;
}

interface EmptyStateContent {
  icon: IconName;
  title: string;
  description: string;

  actionLabel?: string;
  action?: () => void;
}

const LibraryEmptyState = ({
  collection,
  totalScores,
  searchQuery = "",
  hasFilters = false,
  hasBrowseSelection = false,
  onImport,
  importMenu,
  onClearSearch,
  onClearFilters,
  onClearBrowse,
  onResetView,
}: LibraryEmptyStateProps) => {
  const { colors } = useAppTheme();

  const hasSearch =
    searchQuery.trim().length > 0;

  const getContent =
    (): EmptyStateContent => {
      if (totalScores === 0) {
        return {
          icon: "library-outline",
          title: "Your library is empty",
          description:
            "Import your first score to start building your music library.",
          actionLabel: "Import Score",
          action: onImport,
        };
      }

      if (hasSearch) {
        return {
          icon: "search-outline",
          title: "No matching scores",
          description:
            `No scores match "${searchQuery.trim()}" within the current selection.`,
          actionLabel: "Clear Search",
          action: onClearSearch,
        };
      }

      if (
        hasFilters &&
        hasBrowseSelection
      ) {
        return {
          icon: "filter-outline",
          title: "No matching scores",
          description:
            "No scores match your current browsing selection and filters.",
          actionLabel: "Reset View",
          action: onResetView,
        };
      }

      if (hasFilters) {
        return {
          icon: "filter-outline",
          title: "No matching scores",
          description:
            "Try adjusting or clearing your active filters.",
          actionLabel: "Clear Filters",
          action: onClearFilters,
        };
      }

      if (hasBrowseSelection) {
        return {
          icon: "albums-outline",
          title: "No scores in this category",
          description:
            "There are no scores in this category within the current collection.",
          actionLabel: "Clear Category",
          action: onClearBrowse,
        };
      }

      switch (collection) {
        case "favourites":
          return {
            icon: "star-outline",
            title: "No favourites yet",
            description:
              "Mark scores as favourites using their options menu to quickly access them here.",
          };

        case "recent":
          return {
            icon: "time-outline",
            title:
              "No recently opened scores",
            description:
              "Scores will appear here as you open them.",
          };

        case "all":
        default:
          return {
            icon: "library-outline",
            title: "No scores available",
            description:
              "There are no scores to display.",
          };
      }
    };

  const content = getContent();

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
          name={content.icon}
          size={34}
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
        {content.title}
      </Text>

      <Text
        style={[
          styles.description,
          {
            color: colors.secondaryText,
          },
        ]}
      >
        {content.description}
      </Text>

      {totalScores === 0 && importMenu ? importMenu : content.action &&
        content.actionLabel && (
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityRole="button"
            onPress={content.action}
            style={[
              styles.actionButton,
              {
                backgroundColor:
                  colors.selectedBackground,
              },
            ]}
          >
            {totalScores === 0 && (
              <Ionicons
                name="add"
                size={20}
                color={colors.accent}
              />
            )}

            <Text
              style={[
                styles.actionLabel,
                {
                  color: colors.accent,
                },
              ]}
            >
              {content.actionLabel}
            </Text>
          </TouchableOpacity>
        )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 48,
  },

  iconContainer: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  title: {
    fontSize: 19,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 8,
  },

  description: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    maxWidth: 340,
  },

  actionButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
    marginTop: 20,
  },

  actionLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
});

export default LibraryEmptyState;
