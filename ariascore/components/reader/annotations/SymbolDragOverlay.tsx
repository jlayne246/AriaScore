
import React from "react";

import {
  StyleSheet,
  View,
} from "react-native";

import {
  Portal,
} from "@gorhom/portal";

import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import MusicalGlyph
  from "../../../src/services/annotations/MusicalGlyph";

import type {
  SymbolDragPreview,
} from "./SymbolPalette";

interface Props {
  preview?: SymbolDragPreview;

  x: SharedValue<number>;
  y: SharedValue<number>;
}

export default function SymbolDragOverlay({
  preview,
  x,
  y,
}: Props) {
  const animatedStyle = useAnimatedStyle(
    () => ({
      transform: [
        { translateX: x.value },
        { translateY: y.value },
      ],
    })
  );

  if (!preview) {
    return null;
  }

  return (
    <Portal hostName="symbol-drag-overlay">
      <View
        pointerEvents="none"
        style={styles.overlay}
      >
        <Animated.View
          pointerEvents="none"

          style={[
            styles.preview,
            animatedStyle,
          ]}
        >
          <MusicalGlyph
            glyph={preview.glyph}

            size={preview.size}

            color={preview.color}
          />
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,

    zIndex: 1000,
    elevation: 1000,
  },

  preview: {
    position: "absolute",

    left: -40,
    top: -40,

    width: 80,
    height: 80,

    alignItems: "center",
    justifyContent: "center",
  },
});
