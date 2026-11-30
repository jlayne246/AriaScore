
import React from "react";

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

  linkCount?: number;

  onManageLinks?: () => void;

  onChange: (
    settings: DrawingSettings
  ) => void;

  onApply: () => void;
}

const appearances = [
  {
    value: "marker",

    label: "Visible marker",

    description:
      "Display a navigation button",
  },
  {
    value: "hotspot",

    label: "Transparent hotspot",

    description:
      "Invisible during reading",
  },
] as const;

export default function LinkSettingsMenu({
  settings,

  colorPresets,

  editingSelected = false,

  linkCount,

  onManageLinks,

  onChange,
  onApply,
}: Props) {
  const { colors } = useAppTheme();

  const appearance =
    settings.linkAppearance ??
    "marker";

  return (
    <View style={styles.container}>
      {!editingSelected && (
        <>
          <Pressable
            accessibilityRole="button"

            onPress={onApply}

            style={styles.createRow}
          >
            <Ionicons
              name="link-outline"
              size={23}
              color={colors.accent}
            />

            <View style={styles.details}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: colors.text,
                  },
                ]}
              >
                Create Link
              </Text>

              <Text
                style={[
                  styles.description,
                  {
                    color:
                      colors.secondaryText,
                  },
                ]}
              >
                Select source and destination
              </Text>
            </View>

            <Ionicons
              name="add"
              size={22}
              color={colors.accent}
            />
          </Pressable>

          {!!onManageLinks && (
            <Pressable
              accessibilityRole="button"

              onPress={
                onManageLinks
              }

              style={styles.manageRow}
            >
              <Ionicons
                name="list-outline"
                size={22}
                color={colors.accent}
              />

              <View style={styles.details}>
                <Text
                  style={[
                    styles.rowTitle,
                    {
                      color: colors.text,
                    },
                  ]}
                >
                  Manage Links
                </Text>

                <Text
                  style={[
                    styles.description,
                    {
                      color:
                        colors.secondaryText,
                    },
                  ]}
                >
                  {linkCount ?? 0}{" "}
                  {linkCount === 1
                    ? "link"
                    : "links"} in this score
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={18}
                color={
                  colors.secondaryText
                }
              />
            </Pressable>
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
        </>
      )}

      <Text
        style={[
          styles.fieldLabel,
          {
            color: colors.text,
          },
        ]}
      >
        Link appearance
      </Text>

      <View style={styles.appearanceList}>
        {appearances.map(option => {
          const selected =
            option.value ===
            appearance;

          const hotspot =
            option.value ===
            "hotspot";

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

                  linkAppearance:
                    option.value,
                })
              }

              style={[
                styles.appearanceRow,

                {
                  backgroundColor:
                    selected
                      ? colors.selectedBackground
                      : colors.surface,
                },
              ]}
            >
              <View
                style={
                  styles.markerPreview
                }
              >
                <View
                  style={[
                    styles.marker,

                    {
                      backgroundColor:
                        hotspot
                          ? "transparent"
                          : settings.color,

                      borderColor:
                        settings.color,

                      borderStyle:
                        hotspot
                          ? "dashed"
                          : "solid",
                    },
                  ]}
                >
                  {!hotspot && (
                    <Ionicons
                      name="arrow-forward"
                      size={17}
                      color="#FFFFFF"
                    />
                  )}
                </View>
              </View>

              <View style={styles.details}>
                <Text
                  style={[
                    styles.rowTitle,
                    {
                      color: colors.text,
                    },
                  ]}
                >
                  {option.label}
                </Text>

                <Text
                  style={[
                    styles.description,
                    {
                      color:
                        colors.secondaryText,
                    },
                  ]}
                >
                  {option.description}
                </Text>
              </View>

              <Ionicons
                name={
                  selected
                    ? "radio-button-on"
                    : "radio-button-off"
                }

                size={20}

                color={
                  selected
                    ? colors.accent
                    : colors.secondaryText
                }
              />
            </Pressable>
          );
        })}
      </View>

      <AnnotationSettingSlider
        label={
          appearance === "hotspot"
            ? "Hotspot size"
            : "Marker size"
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
            : "Use Tool"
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

  details: {
    flex: 1,
    gap: 4,
  },

  createRow: {
    minHeight: 64,

    padding: 12,
    borderRadius: 9,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  manageRow: {
    minHeight: 50,

    paddingHorizontal: 6,
    borderRadius: 8,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  rowTitle: {
    fontSize: 14,
    fontWeight: "600",
  },

  description: {
    fontSize: 12,
    lineHeight: 17,
  },

  fieldLabel: {
    fontSize: 13,
    fontWeight: "500",
  },

  appearanceList: {
    gap: 8,
  },

  appearanceRow: {
    minHeight: 66,

    padding: 8,

    borderRadius: 9,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  markerPreview: {
    width: 44,
    height: 44,

    borderRadius: 6,

    backgroundColor: "#FFFFFF",

    alignItems: "center",
    justifyContent: "center",
  },

  marker: {
    width: 28,
    height: 28,

    borderRadius: 14,

    borderWidth: 1.5,

    alignItems: "center",
    justifyContent: "center",
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
