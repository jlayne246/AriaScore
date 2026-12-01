
import React from "react";

import {
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  MaterialCommunityIcons,
} from "@expo/vector-icons";

import type {
  LinkAppearance,
  LinkMarker,
} from "./types";

import {
  getLinkMarkerLabel,
  normalizeLinkMarker,
} from "./linkMarkers";

import MusicalGlyph from "./MusicalGlyph";

interface Props {
  marker?: LinkMarker;

  appearance?: LinkAppearance;

  color: string;
  opacity?: number;

  size: number;

  maxWidth?: number;

  targetPageIndex?: number;

  editing?: boolean;
  fontReady?: boolean;
}

function getForegroundColor(color: string) {
  const hex = color.replace("#", "");

  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    return "#FFFFFF";
  }

  const channels = [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ].map(channel => {
    const value = channel / 255;

    return value <= 0.04045
      ? value / 12.92
      : Math.pow(
          (value + 0.055) / 1.055,
          2.4
        );
  });

  const luminance =
    0.2126 * channels[0] +
    0.7152 * channels[1] +
    0.0722 * channels[2];

  return luminance > 0.25
    ? "#161616"
    : "#FFFFFF";
}

export function getLinkMarkerDimensions(
  marker: LinkMarker | undefined,
  appearance: LinkAppearance,
  size: number,
  targetPageIndex?: number
) {
  const resolved =
    normalizeLinkMarker(marker);

  if (
    appearance === "hotspot" ||
    resolved.type === "arrow" ||
    resolved.type === "symbol"
  ) {
    return {
      width: size,
      height: size,
    };
  }

  const label = getLinkMarkerLabel(
    resolved,
    targetPageIndex
  );

  return {
    width: Math.max(
      size,
      label.length * size * 0.46 +
        size * 0.6
    ),

    height: size,
  };
}

export default function LinkMarkerView({
  marker,

  appearance = "marker",

  color,
  opacity = 1,

  size,
  maxWidth,

  targetPageIndex,

  editing = false,
  fontReady = false,
}: Props) {
  const resolved =
    normalizeLinkMarker(marker);

  const dimensions =
    getLinkMarkerDimensions(
      resolved,
      appearance,
      size,
      targetPageIndex
    );

  const markerWidth = Math.min(
    dimensions.width,
    maxWidth ?? dimensions.width
  );

  if (appearance === "hotspot") {
    if (!editing) return null;

    return (
      <View
        style={[
          styles.marker,

          {
            width: markerWidth,
            height: dimensions.height,

            borderRadius: 4,
            borderWidth: 1.5,
            borderStyle: "dashed",

            borderColor: color,

            backgroundColor:
              "rgba(255,255,255,0.35)",
          },
        ]}
      />
    );
  }

  const filled =
    resolved.style === "filled";

  const outlined =
    resolved.style === "outlined";

  const squareMarker =
    resolved.type === "arrow" ||
    resolved.type === "symbol";

  const foreground = filled
    ? getForegroundColor(color)
    : color;

  const label = getLinkMarkerLabel(
    resolved,
    targetPageIndex
  );

  const fontSize =
    resolved.type === "symbol"
      ? size * 1.4
      : size * 0.58;

  return (
    <View
      pointerEvents="none"

      style={[
        styles.marker,

        {
          width: markerWidth,

          height: dimensions.height,

          opacity,

          backgroundColor: filled
            ? color
            : "transparent",

          borderWidth: outlined
            ? Math.max(1, size * 0.045)
            : 0,

          borderColor: color,

          borderRadius: squareMarker
            ? size / 2
            : size * 0.18,

          paddingHorizontal:
            squareMarker
              ? 0
              : size * 0.12,
        },
      ]}
    >
      {resolved.type === "arrow" ? (
        <MaterialCommunityIcons
          name="arrow-right"
          size={size * 0.68}
          color={foreground}
        />
      ) : resolved.type === "symbol" ? (
        <MusicalGlyph
          glyph={resolved.glyph}
          size={size * 0.65}
          color={foreground}
        />
      ) : (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          style={{
            color: foreground,
            fontSize: size * 0.58,
            fontWeight: "600",
            includeFontPadding: false,
            textAlign: "center",
          }}
        >
          {label}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  marker: {
    alignItems: "center",
    justifyContent: "center",
  },
});
