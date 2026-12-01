
import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import type {
  DrawingSettings,
  LinkMarker,
  LinkMarkerStyle,
} from "../../../src/services/annotations/types";

import {
  normalizeLinkMarker,
  isValidLinkMarker,
  MAX_LINK_LABEL_LENGTH,
} from "../../../src/services/annotations/linkMarkers";

import {
  symbolGroups,
  symbolsById,
} from "../../../src/services/annotations/symbols";

import LinkMarkerView
  from "../../../src/services/annotations/LinkMarkerView";

import AnnotationSettingSlider
  from "./AnnotationSettingSlider";

import AnnotationColourSelector
  from "./AnnotationColourSelector";

import AnnotationActionButton
  from "./AnnotationActionButton";

import MusicalGlyph
  from "../../../src/services/annotations/MusicalGlyph";

interface Props {
  settings: DrawingSettings;

  colorPresets?: string[];

  editingSelected?: boolean;

  linkCount?: number;

  fontReady?: boolean;

  targetPageIndex?: number;

  onManageLinks?: () => void;

  onChange: (
    settings: DrawingSettings
  ) => void;

  onApply: () => void;
}

type MarkerType =
  LinkMarker["type"] | "hotspot";

type IconName =
  keyof typeof Ionicons.glyphMap;

const markerTypes: {
  value: MarkerType;
  label: string;
  icon: IconName;
}[] = [
  {
    value: "arrow",
    label: "Navigation arrow",
    icon: "arrow-forward",
  },
  {
    value: "page",
    label: "Page number",
    icon: "document-outline",
  },
  {
    value: "text",
    label: "Custom text",
    icon: "text-outline",
  },
  {
    value: "symbol",
    label: "Musical symbol",
    icon: "musical-notes-outline",
  },
  {
    value: "hotspot",
    label: "Transparent hotspot",
    icon: "scan-outline",
  },
];

const markerStyles: {
  value: LinkMarkerStyle;
  label: string;
}[] = [
  {
    value: "filled",
    label: "Filled",
  },
  {
    value: "outlined",
    label: "Outlined",
  },
  {
    value: "plain",
    label: "Plain",
  },
];

export default function LinkSettingsMenu({
  settings,

  colorPresets,

  editingSelected = false,

  linkCount,

  fontReady = false,

  targetPageIndex,

  onManageLinks,

  onChange,
  onApply,
}: Props) {
  const { colors } = useAppTheme();

  const appearance =
    settings.linkAppearance ?? "marker";

  const marker =
    normalizeLinkMarker(
      settings.linkMarker
    );

  const hotspot =
    appearance === "hotspot";

  const navigationSymbols =
    symbolGroups.find(
      group => group.group === "Navigation"
    )?.symbols ?? [];

  const markerType: MarkerType =
    hotspot
      ? "hotspot"
      : marker.type;

  const selectedSymbol =
    marker.type === "symbol"
      ? symbolsById.get(marker.glyph)
      : undefined;

  const valid =
    hotspot ||
    isValidLinkMarker(
      settings.linkMarker
    );

  const updateMarker = (
    next: LinkMarker
  ) => {
    onChange({
      ...settings,
      linkAppearance: "marker",
      linkMarker: next,
    });
  };

  const changeMarkerType = (
    type: MarkerType
  ) => {
    if (type === "hotspot") {
      onChange({
        ...settings,

        linkAppearance: "hotspot",

        linkMarker: marker,
      });

      return;
    }

    if (marker.type === type) {
      updateMarker(marker);
      return;
    }

    const style = marker.style;

    switch (type) {
      case "arrow":
        updateMarker({
          type: "arrow",
          style,
        });
        break;

      case "page":
        updateMarker({
          type: "page",
          style,
          showPrefix: true,
        });
        break;

      case "text":
        updateMarker({
          type: "text",
          style,
          text: "",
        });
        break;

      case "symbol":
        updateMarker({
          type: "symbol",
          style,
          glyph: "",
        });

        break;
    }
  };

  // Retain an incomplete symbol draft while
  // the user is choosing its glyph.

  const draftMarker =
    settings.linkMarker ?? marker;

  const effectiveMarkerType =
    hotspot
      ? "hotspot"
      : draftMarker.type;

  const changeStyle = (
    style: LinkMarkerStyle
  ) => {
    updateMarker({
      ...draftMarker,
      style,
    });
  };

  const selectSymbol = (
    glyph: string
  ) => {
    updateMarker({
      type: "symbol",
      style: draftMarker.style,
      glyph,
    });
  };

  const fieldLabel = (
    label: string
  ) => (
    <Text
      style={[
        styles.fieldLabel,
        { color: colors.text },
      ]}
    >
      {label}
    </Text>
  );

  const divider = (
    <View
      style={[
        styles.divider,
        {
          backgroundColor:
            colors.separator,
        },
      ]}
    />
  );

  return (
    <View style={styles.container}>
      {fieldLabel("Marker type")}

      <View style={styles.markerList}>
        {markerTypes.map(option => {
          const selected =
            effectiveMarkerType ===
            option.value;

          return (
            <Pressable
              key={option.value}

              accessibilityRole="radio"

              accessibilityState={{
                checked: selected,
              }}

              onPress={() =>
                changeMarkerType(
                  option.value
                )
              }

              style={[
                styles.markerRow,

                selected && {
                  backgroundColor:
                    colors.selectedBackground,
                },
              ]}
            >
              <Ionicons
                name={option.icon}
                size={21}
                color={colors.accent}
              />

              <Text
                style={[
                  styles.flex,
                  styles.rowTitle,
                  {
                    color: colors.text,
                  },
                ]}
              >
                {option.label}
              </Text>

              {selected && (
                <Ionicons
                  name="checkmark"
                  size={19}
                  color={colors.accent}
                />
              )}
            </Pressable>
          );
        })}
      </View>

      {!hotspot &&
        draftMarker.type === "page" && (
        <>
          {divider}

          <Pressable
            accessibilityRole="checkbox"

            accessibilityState={{
              checked:
                draftMarker.showPrefix,
            }}

            onPress={() =>
              updateMarker({
                ...draftMarker,

                showPrefix:
                  !draftMarker.showPrefix,
              })
            }

            style={styles.checkboxRow}
          >
            <Ionicons
              name={
                draftMarker.showPrefix
                  ? "checkbox"
                  : "square-outline"
              }

              size={21}
              color={colors.accent}
            />

            <Text
              style={[
                styles.rowTitle,
                {
                  color: colors.text,
                },
              ]}
            >
              Include page prefix (p.)
            </Text>
          </Pressable>

          <View style={styles.field}>
            {fieldLabel(
              "Page label override"
            )}

            <TextInput
              accessibilityLabel="Page label override"

              placeholder="Automatic"

              placeholderTextColor={
                colors.tertiaryText
              }

              maxLength={
                MAX_LINK_LABEL_LENGTH
              }

              value={
                draftMarker.labelOverride ??
                ""
              }

              onChangeText={
                labelOverride =>
                  updateMarker({
                    ...draftMarker,
                    labelOverride,
                  })
              }

              style={[
                styles.input,

                {
                  color: colors.text,

                  borderColor:
                    colors.border,

                  backgroundColor:
                    colors.surface,
                },
              ]}
            />

            <Text
              style={[
                styles.hint,
                {
                  color:
                    colors.secondaryText,
                },
              ]}
            >
              Defaults to the destination's
              PDF page number.
            </Text>
          </View>
        </>
      )}

      {!hotspot &&
        draftMarker.type === "text" && (
        <View style={styles.field}>
          {fieldLabel("Marker text")}

          <TextInput
            accessibilityLabel="Marker text"

            placeholder="e.g. To Trio"

            placeholderTextColor={
              colors.tertiaryText
            }

            maxLength={
              MAX_LINK_LABEL_LENGTH
            }

            value={draftMarker.text}

            onChangeText={text =>
              updateMarker({
                ...draftMarker,
                text,
              })
            }

            style={[
              styles.input,

              {
                color: colors.text,

                borderColor:
                  colors.border,

                backgroundColor:
                  colors.surface,
              },
            ]}
          />
        </View>
      )}

      {!hotspot &&
        draftMarker.type === "symbol" && (
          <View style={styles.field}>
            {fieldLabel("Navigation symbols")}

            <View style={styles.symbolGrid}>
              {navigationSymbols.map(symbol => {
                const entry =
                  symbolsById.get(symbol.id);

                if (!entry) return null;

                const selected =
                  draftMarker.glyph === symbol.id;

                return (
                  <Pressable
                    key={symbol.id}
                    accessibilityRole="radio"
                    accessibilityLabel={entry.label}
                    accessibilityState={{
                      checked: selected,
                    }}
                    onPress={() =>
                      updateMarker({
                        ...draftMarker,
                        glyph: symbol.id,
                      })
                    }
                    style={[
                      styles.symbolTile,
                      {
                        backgroundColor: selected
                          ? colors.selectedBackground
                          : colors.surface,

                        borderColor: selected
                          ? colors.accent
                          : colors.border,
                      },
                    ]}
                  >
                    <MusicalGlyph
                      glyph={symbol.id}
                      size={26}
                      color={
                        selected
                          ? colors.accent
                          : colors.text
                      }
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
      )}

      {!hotspot && (
        <>
          {divider}

          <View style={styles.field}>
            {fieldLabel("Marker style")}

            <View
              style={[
                styles.segmented,
                {
                  backgroundColor:
                    colors.surface,
                },
              ]}
            >
              {markerStyles.map(option => {
                const selected =
                  draftMarker.style ===
                  option.value;

                return (
                  <Pressable
                    key={option.value}

                    accessibilityRole="radio"

                    accessibilityState={{
                      checked: selected,
                    }}

                    onPress={() =>
                      changeStyle(
                        option.value
                      )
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

      <AnnotationSettingSlider
        label={
          hotspot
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

      <View style={styles.field}>
        {fieldLabel("Preview")}

        <View style={styles.preview}>
          <LinkMarkerView
            marker={draftMarker}

            appearance={appearance}

            color={settings.color}

            opacity={settings.opacity}

            size={Math.max(
              32,
              settings.width * 1.8
            )}

            maxWidth={240}

            targetPageIndex={
              targetPageIndex
            }

            editing

            fontReady={fontReady}
          />
        </View>

        {hotspot && (
          <Text
            style={[
              styles.hint,
              {
                color:
                  colors.secondaryText,
              },
            ]}
          >
            Visible while editing.
            Transparent during reading.
          </Text>
        )}
      </View>

      {divider}

      <AnnotationActionButton
        label={
          editingSelected
            ? "Apply Changes"
            : "Create Link"
        }

        disabled={!valid}

        onPress={onApply}
      />

      {!editingSelected &&
        !!onManageLinks && (
        <Pressable
          accessibilityRole="button"

          onPress={onManageLinks}

          style={styles.manageRow}
        >
          <Ionicons
            name="list-outline"
            size={22}
            color={colors.accent}
          />

          <View style={styles.flex}>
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
                styles.hint,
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 14,
  },

  flex: {
    flex: 1,
  },

  field: {
    gap: 8,
  },

  fieldLabel: {
    fontSize: 13,
    fontWeight: "500",
  },

  rowTitle: {
    fontSize: 14,
    fontWeight: "500",
  },

  markerList: {
    gap: 3,
  },

  markerRow: {
    minHeight: 44,

    paddingHorizontal: 10,

    borderRadius: 8,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  checkboxRow: {
    minHeight: 38,

    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },

  input: {
    minHeight: 42,

    paddingHorizontal: 10,

    borderWidth:
      StyleSheet.hairlineWidth,

    borderRadius: 8,

    fontSize: 14,
  },

  hint: {
    fontSize: 12,
    lineHeight: 17,
  },

  symbolSelector: {
    minHeight: 46,

    paddingHorizontal: 10,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,

    borderRadius: 8,
  },

  symbolPicker: {
    padding: 8,
    gap: 4,
    borderRadius: 8,
  },

  categoryRow: {
    minHeight: 38,

    paddingHorizontal: 6,

    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  symbolGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },

  symbolTile: {
    width: 44,
    height: 48,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },

  glyph: {
    fontFamily: "Bravura",
    fontSize: 26,
    lineHeight: 44,
    includeFontPadding: false,
    textAlign: "center",
    textAlignVertical: "center",
    // transform: [{ translateY: 5 }],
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

  preview: {
    minHeight: 84,

    padding: 12,

    borderRadius: 8,

    backgroundColor: "#FFFFFF",

    alignItems: "center",
    justifyContent: "center",

    overflow: "hidden",
  },

  manageRow: {
    minHeight: 48,

    paddingHorizontal: 6,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
