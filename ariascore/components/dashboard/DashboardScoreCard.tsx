
import React, {
  memo,
  useEffect,
  useState,
} from "react";

import {
  View,
  Text,
  Image,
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

import {
  getScoreTitle,
  getScoreAttribution,
} from "../../utils/library/attribution";

import AriaScorePdfRenderer from
  "../../native/AriaScorePdfRenderer";

// -----------------------------
// Dimensions
// -----------------------------

export const DASHBOARD_SCORE_CARD_WIDTH = 144;

// -----------------------------
// Shared thumbnail
// -----------------------------

interface DashboardScoreThumbnailProps {
  uri: string;

  width?: number;
  height?: number;
}

export const DashboardScoreThumbnail = memo(
  ({
    uri,
    width = 112,
    height = 152,
  }: DashboardScoreThumbnailProps) => {
    const { colors } = useAppTheme();

    const [thumbnail, setThumbnail] =
      useState<{
        sourceUri: string;
        imageUri: string;
      } | null>(null);

    const thumbnailUri =
      thumbnail?.sourceUri === uri
        ? thumbnail.imageUri
        : null;

    useEffect(() => {
      let cancelled = false;

      if (!uri) return;

      const loadThumbnail = async () => {
        try {
          const result =
            await AriaScorePdfRenderer.renderPage({
              pdfPath: uri,
              page: 1,
              width: 220,
              height: 300,
            });

          if (!cancelled && result.uri) {
            setThumbnail({
              sourceUri: uri,
              imageUri: result.uri,
            });
          }
        } catch (error) {
          if (!cancelled) {
            console.warn(
              "Failed to load dashboard thumbnail:",
              error
            );
          }
        }
      };

      void loadThumbnail();

      return () => {
        cancelled = true;
      };
    }, [uri]);

    return (
      <View
        style={[
          styles.thumbnailContainer,
          {
            width,
            height,
            backgroundColor:
              colors.surfaceSecondary,
          },
        ]}
      >
        {thumbnailUri ? (
          <Image
            source={{
              uri: thumbnailUri,
            }}
            resizeMode="contain"
            style={styles.thumbnail}
            onError={() =>
              setThumbnail(null)
            }
          />
        ) : (
          <Ionicons
            name="document-text-outline"
            size={32}
            color={colors.tertiaryText}
          />
        )}
      </View>
    );
  }
);

DashboardScoreThumbnail.displayName =
  "DashboardScoreThumbnail";

// -----------------------------
// Score card
// -----------------------------

interface DashboardScoreCardProps {
  item: MusicItemWithAllData;

  onOpen: (
    item: MusicItemWithAllData
  ) => void;

  showFavouriteIndicator?: boolean;
}

const DashboardScoreCard = ({
  item,
  onOpen,
  showFavouriteIndicator = false,
}: DashboardScoreCardProps) => {
  const { colors } = useAppTheme();

  const title =
    getScoreTitle(item);

  const attribution =
    getScoreAttribution(item);

  const isFavourite =
    item.is_favourite === 1;

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => onOpen(item)}

      accessibilityRole="button"
      accessibilityLabel={[
        title,
        attribution.isUnknown
          ? null
          : attribution.displayName,
        isFavourite
          ? "Favourite score"
          : null,
      ]
        .filter(Boolean)
        .join(", ")}

      style={styles.card}
    >
      <View
        style={[
          styles.coverContainer,
          {
            backgroundColor:
              colors.surface,

            borderColor:
              colors.separator,
          },
        ]}
      >
        <DashboardScoreThumbnail
          uri={item.uri}
          width={112}
          height={152}
        />

        {showFavouriteIndicator &&
          isFavourite && (
            <View
              style={[
                styles.favouriteBadge,
                {
                  backgroundColor:
                    colors.elevated,
                },
              ]}
            >
              <Ionicons
                name="star"
                size={15}
                color={colors.favourite}
              />
            </View>
          )}
      </View>

      <View style={styles.details}>
        <Text
          numberOfLines={2}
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
          numberOfLines={1}
          style={[
            styles.attribution,
            {
              color:
                colors.secondaryText,
            },
          ]}
        >
          {attribution.isUnknown
            ? item.metadata?.document_type ??
              "Score"
            : attribution.displayName}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: DASHBOARD_SCORE_CARD_WIDTH,
  },

  coverContainer: {
    height: 180,

    alignItems: "center",
    justifyContent: "center",

    borderRadius: 12,
    borderWidth:
      StyleSheet.hairlineWidth,

    overflow: "hidden",
  },

  thumbnailContainer: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 3,
  },

  thumbnail: {
    width: "100%",
    height: "100%",
  },

  details: {
    paddingTop: 9,
    paddingHorizontal: 2,
    gap: 4,
  },

  title: {
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 19,
  },

  attribution: {
    fontSize: 12,
    lineHeight: 16,
  },

  favouriteBadge: {
    position: "absolute",
    top: 8,
    right: 8,

    width: 26,
    height: 26,

    borderRadius: 13,

    alignItems: "center",
    justifyContent: "center",
  },
});

export default memo(DashboardScoreCard);
