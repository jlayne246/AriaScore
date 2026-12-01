
import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import type {
  DrawingSettings,
} from "../../../src/services/annotations/types";

import AnnotationSettingSlider
  from "./AnnotationSettingSlider";

import AnnotationColourSelector
  from "./AnnotationColourSelector";

import AnnotationActionButton
  from "./AnnotationActionButton";

interface Props {
  settings: DrawingSettings;

  colorPresets?: string[];

  editingSelected?: boolean;

  onChange: (
    settings: DrawingSettings
  ) => void;

  onApply: () => void;
}

const fonts = [
  {
    value: "system",
    label: "System",
  },
  {
    value: "serif",
    label: "Serif",
  },
  {
    value: "monospace",
    label: "Monospace",
  },
] as const;

function getPreviewFont(
  font: DrawingSettings["font"]
): string | undefined {
  switch (font) {
    case "serif":
      return Platform.OS === "ios"
        ? "Times New Roman"
        : "serif";

    case "monospace":
      return Platform.OS === "ios"
        ? "Courier New"
        : "monospace";

    default:
      return undefined;
  }
}

export default function TextSettingsMenu({
  settings,

  colorPresets,

  editingSelected = false,

  onChange,
  onApply,
}: Props) {
  const { colors } = useAppTheme();

  const [inputText, setInputText] = useState(
    settings.text ?? ""
  );

  const selectedFont =
    settings.font ?? "system";

  const hasText = !!inputText.trim();

  return (
    <View style={styles.container}>
      <View style={styles.field}>
        <Text
          style={[
            styles.label,
            {
              color: colors.text,
            },
          ]}
        >
          Annotation text
        </Text>

        <TextInput
          accessibilityLabel="Annotation text"

          placeholder="Enter text…"

          placeholderTextColor={
            colors.tertiaryText
          }

          multiline

          maxLength={500}

          defaultValue={inputText}

          onChangeText={text => {
            setInputText(text);

            onChange({
              ...settings,
              text,
            });
          }}

          style={[
            styles.input,
            {
              color: colors.text,

              backgroundColor:
                colors.surface,

              borderColor:
                colors.border,
            },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text
          style={[
            styles.label,
            {
              color: colors.text,
            },
          ]}
        >
          Font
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
          {fonts.map(font => {
            const selected =
              selectedFont ===
              font.value;

            return (
              <Pressable
                key={font.value}

                accessibilityRole="radio"

                accessibilityState={{
                  checked: selected,
                }}

                onPress={() =>
                  onChange({
                    ...settings,
                    font: font.value,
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
                  {font.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.preview}>
        <Text
          numberOfLines={3}

          style={{
            fontFamily:
              getPreviewFont(
                selectedFont
              ),

            fontSize:
              Math.min(
                settings.width,
                40
              ),

            color:
              settings.color,

            opacity:
              settings.opacity,

            textAlign: "center",
          }}
        >
          {inputText.trim() || "Sample text"}
        </Text>
      </View>

      <AnnotationSettingSlider
        label="Font size"

        value={settings.width}

        minimumValue={1}
        maximumValue={72}

        onChange={width =>
          onChange({
            ...settings,
            width,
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
            : "Add Text"
        }

        disabled={!hasText}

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

  input: {
    minHeight: 76,

    padding: 10,

    borderWidth:
      StyleSheet.hairlineWidth,

    borderRadius: 8,

    fontSize: 14,

    textAlignVertical: "top",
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
    fontSize: 12,
    fontWeight: "500",
  },

  preview: {
    backgroundColor: "#FFFFFF",

    borderRadius: 8,

    minHeight: 72,

    padding: 10,

    alignItems: "center",
    justifyContent: "center",
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
