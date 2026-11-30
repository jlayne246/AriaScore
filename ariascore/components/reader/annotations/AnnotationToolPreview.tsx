
import React from "react";

import {
  View,
  Text,
  StyleSheet,
} from "react-native";

import Svg, {
  Path,
} from "react-native-svg";

import {
  symbolsById,
} from "../../../src/services/annotations/symbols";

import type {
  DrawingSettings,
} from "../../../src/services/annotations/types";

interface Props {
  settings: DrawingSettings;

  fontReady?: boolean;
}

export default function AnnotationToolPreview({
  settings,
  fontReady = false,
}: Props) {
  const isDrawing =
    settings.tool === "pen" ||
    settings.tool === "highlighter" ||
    settings.tool === "eraser";

  const symbol = settings.glyph
    ? symbolsById.get(settings.glyph)
    : undefined;

  if (isDrawing) {
    return (
      <View style={styles.preview}>
        <Svg
          width="100%"
          height={64}
          viewBox="0 0 300 64"
        >
          <Path
            d="M30 44 C65 -10 85 54 125 42 S172 2 265 24"

            fill="none"

            stroke={
              settings.tool === "eraser"
                ? "#CDD2D9"
                : settings.color
            }

            strokeWidth={
              settings.width
            }

            opacity={
              settings.opacity
            }

            strokeLinecap="round"
          />
        </Svg>
      </View>
    );
  }

  if (
    settings.tool === "symbol" &&
    symbol &&
    fontReady
  ) {
    return (
      <View style={styles.preview}>
        <Text
          style={{
            fontFamily: "Bravura",

            fontSize: settings.width,

            color: settings.color,

            opacity: settings.opacity,

            includeFontPadding: false,
          }}
        >
          {symbol.character}
        </Text>
      </View>
    );
  }

  if (settings.tool === "text") {
    return (
      <View style={styles.preview}>
        <Text
          numberOfLines={3}

          style={{
            fontSize: settings.width,

            color: settings.color,

            opacity: settings.opacity,

            textAlign: "center",
          }}
        >
          {settings.text?.trim() ||
            "Sample text"}
        </Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  preview: {
    backgroundColor: "#FFFFFF",

    borderRadius: 8,

    minHeight: 72,

    paddingHorizontal: 12,
    paddingVertical: 8,

    alignItems: "center",
    justifyContent: "center",
  },
});
