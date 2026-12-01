
import React from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import type {
  DrawingSettings,
} from "../../../src/services/annotations/types";

import AnnotationToolPreview
  from "./AnnotationToolPreview";

import AnnotationSettingSlider
  from "./AnnotationSettingSlider";

import AnnotationColourSelector
  from "./AnnotationColourSelector";

import AnnotationActionButton
  from "./AnnotationActionButton";

interface Props {
  settings: DrawingSettings;

  colorPresets?: string[];

  onChange: (
    settings: DrawingSettings
  ) => void;

  onApply: () => void;

  editingSelected?: boolean;
}

const eraserOptions = [
  {
    value: "strokes",
    label: "Strokes",
  },
  {
    value: "objects",
    label: "Objects",
  },
  {
    value: "all",
    label: "Both",
  },
] as const;

export default function DrawingSettingsMenu({
  settings,
  colorPresets,
  onChange,
  onApply,
  editingSelected = false,
}: Props) {
  const { colors } = useAppTheme();

  const isEraser =
    settings.tool === "eraser";

  return (
    <View style={styles.container}>
      <AnnotationToolPreview
        settings={settings}
      />

      <AnnotationSettingSlider
        label={
          isEraser
            ? "Eraser size"
            : "Stroke width"
        }

        value={settings.width}

        minimumValue={1}
        maximumValue={32}

        onChange={width =>
          onChange({
            ...settings,
            width,
          })
        }
      />

      {isEraser ? (
        <View style={styles.field}>
          <Text
            style={[
              styles.label,
              {
                color: colors.text,
              },
            ]}
          >
            Erase
          </Text>

          <View
            style={[
              styles.segmented,

              {
                backgroundColor:
                  colors.surface,
              },
            ]}
          >
            {eraserOptions.map(option => {
              const selected =
                settings.eraserBehavior ===
                option.value;

              return (
                <Pressable
                  key={option.value}

                  accessibilityRole="radio"

                  accessibilityState={{
                    checked: selected,
                  }}

                  onPress={() =>
                    onChange({
                      ...settings,

                      eraserBehavior:
                        option.value,
                    })
                  }

                  style={[
                    styles.segment,

                    selected && {
                      backgroundColor:
                        colors.selectedBackground,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentLabel,

                      {
                        color: selected
                          ? colors.accent
                          : colors.secondaryText,
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <>
          <AnnotationSettingSlider
            label="Opacity"

            value={settings.opacity}

            minimumValue={0.1}
            maximumValue={1}
            step={0.05}

            displayValue={
              `${Math.round(
                settings.opacity * 100
              )}%`
            }

            onChange={opacity =>
              onChange({
                ...settings,
                opacity,
              })
            }
          />

          <AnnotationColourSelector
            color={settings.color}

            presets={colorPresets}

            onChange={color =>
              onChange({
                ...settings,
                color,
              })
            }
          />
        </>
      )}

      <View
        style={[
          styles.divider,
          {
            backgroundColor:
              colors.separator,
          },
        ]}
      />

      <AnnotationActionButton
        label={
          editingSelected
            ? "Apply Changes"
            : "Start Drawing"
        }

        onPress={onApply}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 14,
  },

  field: {
    gap: 8,
  },

  label: {
    fontSize: 13,
    fontWeight: "500",
  },

  segmented: {
    flexDirection: "row",
    borderRadius: 9,
    padding: 3,
    gap: 3,
  },

  segment: {
    flex: 1,
    minHeight: 36,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },

  segmentLabel: {
    fontSize: 13,
    fontWeight: "500",
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
