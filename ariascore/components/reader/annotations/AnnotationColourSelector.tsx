
import React, {
  useState,
} from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import {
  AnnotationColorPicker,
} from "../../../src/services/annotations/AnnotationColourPicker";

import {
  annotationColorSwatches,
} from "../../../src/services/annotations/annotationPreferences";

interface Props {
  color: string;

  presets?: string[];

  onChange: (color: string) => void;
}

function getCheckmarkColour(
  color: string
): string {
  const hex = color.replace("#", "");

  if (!/^[0-9A-Fa-f]{6}$/.test(hex)) {
    return "#FFFFFF";
  }

  const rgb = [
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
    0.2126 * rgb[0] +
    0.7152 * rgb[1] +
    0.0722 * rgb[2];

  return luminance > 0.179
    ? "#161616"
    : "#FFFFFF";
}

export default function AnnotationColourSelector({
  color,
  presets = [],
  onChange,
}: Props) {
  const { colors } = useAppTheme();

  const [
    customOpen,
    setCustomOpen,
  ] = useState(false);

  const selectedColor =
    color.toUpperCase();

  const swatches = Array.from(
    new Set(
      [
        ...annotationColorSwatches,
        ...presets,
        color,
      ].map(value =>
        value.toUpperCase()
      )
    )
  );

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text
          style={[
            styles.label,
            {
              color: colors.text,
            },
          ]}
        >
          Colour
        </Text>

        <Text
          style={[
            styles.hex,
            {
              color:
                colors.secondaryText,
            },
          ]}
        >
          {selectedColor}
        </Text>
      </View>

      <View style={styles.swatches}>
        {swatches.map(swatch => {
          const selected =
            selectedColor === swatch;

          return (
            <Pressable
              key={swatch}

              accessibilityRole="button"

              accessibilityLabel={
                `Colour ${swatch}`
              }

              accessibilityState={{
                selected,
              }}

              onPress={() =>
                onChange(swatch)
              }

              style={styles.swatchTouch}
            >
              <View
                style={[
                  styles.swatch,

                  {
                    backgroundColor:
                      swatch,

                    borderColor:
                      selected
                        ? colors.accent
                        : colors.border,
                  },
                ]}
              >
                {selected && (
                  <Ionicons
                    name="checkmark"
                    size={17}

                    color={
                      getCheckmarkColour(
                        swatch
                      )
                    }
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"

        accessibilityState={{
          expanded: customOpen,
        }}

        onPress={() =>
          setCustomOpen(
            previous => !previous
          )
        }

        style={styles.customButton}
      >
        <Ionicons
          name="color-palette-outline"
          size={20}
          color={colors.accent}
        />

        <Text
          style={[
            styles.customLabel,
            {
              color: colors.accent,
            },
          ]}
        >
          Custom colour
        </Text>

        <Ionicons
          name={
            customOpen
              ? "chevron-up"
              : "chevron-down"
          }

          size={16}

          color={
            colors.secondaryText
          }
        />
      </Pressable>

      {customOpen && (
        <AnnotationColorPicker
          color={color}

          onChange={value =>
            onChange(
              value.toUpperCase()
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },

  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  label: {
    fontSize: 13,
    fontWeight: "500",
  },

  hex: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },

  swatches: {
    flexDirection: "row",
    flexWrap: "wrap",
  },

  swatchTouch: {
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },

  customButton: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  customLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
});
