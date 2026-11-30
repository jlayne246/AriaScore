
import React, {
  type ReactNode,
} from "react";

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

import {
  getScoreTitle,
  getScoreAttribution,
} from "../../utils/library/attribution";

import type {
  DashboardReadingPosition,
} from "../../utils/dashboard/queries";

interface DashboardContinueReadingProps {
  position: DashboardReadingPosition | null;

  onOpen: (
    position: DashboardReadingPosition
  ) => void;

  thumbnail?: ReactNode;
}

const DashboardContinueReading = ({
  position,
  onOpen,
  thumbnail,
}: DashboardContinueReadingProps) => {
  const { colors } = useAppTheme();

  if (!position) {
    return null;
  }

  const {
    item,
    currentPage,
    totalPages,
    hasSavedPosition,
  } = position;

  const title =
    getScoreTitle(item);

  const attribution =
    getScoreAttribution(item);

  const showProgress =
    hasSavedPosition &&
    totalPages !== null &&
    totalPages > 0;

  const progress =
    showProgress && totalPages !== null
      ? Math.min(
          1,
          Math.max(
            0,
            currentPage / totalPages
          )
        )
      : 0;

  const progressWidth =
    `${progress * 100}%` as const;

  const positionLabel =
    hasSavedPosition
      ? totalPages !== null
        ? `Page ${currentPage} of ${totalPages}`
        : `Page ${currentPage}`
      : totalPages !== null
        ? `Last opened score · ${totalPages} ${
            totalPages === 1
              ? "page"
              : "pages"
          }`
        : "Last opened score";

  return (
    <View style={styles.container}>
      <Text
        style={[
          styles.sectionTitle,
          {
            color: colors.text,
          },
        ]}
      >
        Continue Reading
      </Text>

      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onOpen(position)}

        accessibilityRole="button"
        accessibilityLabel={
          `Continue reading ${title}, ${positionLabel}`
        }

        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.separator,
          },
        ]}
      >
        <View
          style={[
            styles.thumbnailContainer,
            {
              backgroundColor:
                colors.surfaceSecondary,
            },
          ]}
        >
          {thumbnail ?? (
            <Ionicons
              name="document-text-outline"
              size={36}
              color={colors.tertiaryText}
            />
          )}
        </View>

        <View style={styles.details}>
          <Text
            numberOfLines={2}
            style={[
              styles.scoreTitle,
              {
                color: colors.text,
              },
            ]}
          >
            {title}
          </Text>

          {!attribution.isUnknown && (
            <Text
              numberOfLines={1}
              style={[
                styles.attribution,
                {
                  color:
                    colors.secondaryText,
                },
              ]}
            >
              {attribution.displayName}
            </Text>
          )}

          {showProgress && (
            <View
              accessibilityRole="progressbar"
              accessibilityLabel="Reading position"
              accessibilityValue={{
                min: 1,
                max: totalPages!,
                now: currentPage,
              }}

              style={[
                styles.progressTrack,
                {
                  backgroundColor:
                    colors.trackInactive,
                },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    width: progressWidth,
                    backgroundColor:
                      colors.accent,
                  },
                ]}
              />
            </View>
          )}

          <Text
            numberOfLines={2}
            style={[
              styles.positionLabel,
              {
                color:
                  colors.secondaryText,
              },
            ]}
          >
            {positionLabel}
          </Text>
        </View>

        <Ionicons
          name="play-circle-outline"
          size={36}
          color={colors.accent}
        />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
  },

  card: {
    flexDirection: "row",
    alignItems: "center",

    minHeight: 144,

    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,

    padding: 16,
    gap: 16,
  },

  thumbnailContainer: {
    width: 80,
    height: 112,

    borderRadius: 6,
    overflow: "hidden",

    alignItems: "center",
    justifyContent: "center",
  },

  details: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },

  scoreTitle: {
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 23,
  },

  attribution: {
    fontSize: 14,
  },

  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    marginTop: 6,
  },

  progressFill: {
    height: "100%",
    borderRadius: 2,
  },

  positionLabel: {
    fontSize: 12,
    marginTop: 2,
  },
});

export default DashboardContinueReading;
