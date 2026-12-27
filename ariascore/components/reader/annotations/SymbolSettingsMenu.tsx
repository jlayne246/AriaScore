
import React from "react";
import { isSpanGlyph, isVerticalSpan, spanSizeLabel } from "../../../src/services/annotations/musicalSpans";
import { configuredHairpinLength, isHairpinGlyph, MIN_HAIRPIN_LENGTH } from "../../../src/services/annotations/hairpins";

import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import type { ViewInstance } from "react-native";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import {
  symbolsById,
  symbolGroups,
} from "../../../src/services/annotations/symbols";

import type {
  DrawingSettings,
} from "../../../src/services/annotations/types";

import SymbolPalette, {
  type SymbolDragPreview,
} from "./SymbolPalette";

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

  category?: string;

  fontReady: boolean;

  recentSymbols?: string[];
  favoriteSymbols?: string[];

  colorPresets?: string[];

  editingSelected?: boolean;

  panelRef: React.RefObject<ViewInstance | null>;

  palmRejection: boolean;

  onChange: (
    settings: DrawingSettings
  ) => void;

  onSelectSymbol: (settings: DrawingSettings) => void;

  onSelectCategory: (
    category: string
  ) => void;

  onToggleFavorite?: (
    glyph: string
  ) => void;

  onPreviewChange: (
    preview: SymbolDragPreview | undefined
  ) => void;

  onDrop?: (
    x: number,
    y: number,
    settings: DrawingSettings
  ) => void | Promise<void>;
}

export default function SymbolSettingsMenu({
  settings,
  category,
  fontReady,

  recentSymbols = [],
  favoriteSymbols = [],

  colorPresets,

  editingSelected = false,

  panelRef,
  palmRejection,

  onChange,
  onSelectSymbol,
  onSelectCategory,
  onToggleFavorite,

  onPreviewChange,
  onDrop,
}: Props) {
  const { colors } = useAppTheme();

  const selectedSymbol =
    settings.glyph
      ? symbolsById.get(settings.glyph)
      : undefined;

  const isFavorite =
    !!settings.glyph &&
    favoriteSymbols.includes(
      settings.glyph
    );

  const activeCategory =
    symbolGroups.find(
      item => item.group === category
    );

  const palette = (ids: string[]) => (
    <SymbolPalette
      ids={ids}

      settings={settings}

      panelRef={panelRef}

      palmRejection={palmRejection}

      onSelect={glyph =>
        onSelectSymbol({
          ...settings,
          glyph,
        })
      }

      onPreviewChange={
        onPreviewChange
      }

      onDrop={
        editingSelected
          ? undefined
          : onDrop
      }
    />
  );

  const sectionLabel = (
    label: string
  ) => (
    <Text
      style={[
        styles.sectionLabel,
        {
          color:
            colors.secondaryText,
        },
      ]}
    >
      {label}
    </Text>
  );

  if (!fontReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          color={colors.accent}
        />

        <Text
          style={{
            color:
              colors.secondaryText,
          }}
        >
          Loading musical symbols…
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {category ? (
        <>
          {palette(
            activeCategory?.symbols.map(
              item => item.id
            ) ?? []
          )}

          {!editingSelected && (
            <Text
              style={[
                styles.hint,
                {
                  color:
                    colors.secondaryText,
                },
              ]}
            >
              {palmRejection
                ? "Tap to select a symbol, then place it with your stylus. Or hold and drag."
                : "Tap to select and return to the score, or hold and drag to place."}
            </Text>
          )}
        </>
      ) : (
        <>
          {favoriteSymbols.length > 0 && (
            <View style={styles.section}>
              {sectionLabel("Favourites")}

              {palette(favoriteSymbols)}
            </View>
          )}

          {recentSymbols.length > 0 && (
            <View style={styles.section}>
              {sectionLabel("Recently used")}

              {palette(recentSymbols)}
            </View>
          )}

          <View style={styles.section}>
            {sectionLabel("Categories")}

            {symbolGroups.map(item => (
              <Pressable
                key={item.group}

                accessibilityRole="button"

                onPress={() =>
                  onSelectCategory(
                    item.group
                  )
                }

                style={styles.categoryRow}
              >
                <Text
                  style={[
                    styles.categoryTitle,
                    {
                      color: colors.text,
                    },
                  ]}
                >
                  {item.group}
                </Text>

                <Ionicons
                  name="chevron-forward"
                  size={17}

                  color={
                    colors.secondaryText
                  }
                />
              </Pressable>
            ))}
          </View>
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

      {selectedSymbol ? (
        <View style={styles.selectionRow}>
          <View style={styles.preview}>
            <MusicalGlyph
              glyph={selectedSymbol.id}
              size={Math.min(48, settings.width)}
              color={settings.color}
              opacity={settings.opacity}
            />
          </View>

          <View style={styles.details}>
            <Text
              numberOfLines={2}

              style={[
                styles.selectedTitle,
                {
                  color: colors.text,
                },
              ]}
            >
              {selectedSymbol.label}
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
              {isHairpinGlyph(selectedSymbol.id) ? "Drag either end, or set horizontal length below" : isSpanGlyph(selectedSymbol.id) ? (isVerticalSpan(selectedSymbol.id) ? "Drag the top or bottom handle to resize" : "Drag either end to resize") : "Selected symbol"}
            </Text>
          </View>

          {!!onToggleFavorite && (
            <Pressable
              accessibilityRole="button"

              accessibilityLabel={
                isFavorite
                  ? "Remove from favourites"
                  : "Add to favourites"
              }

              accessibilityState={{
                selected: isFavorite,
              }}

              onPress={() => {
                if (settings.glyph) {
                  onToggleFavorite(
                    settings.glyph
                  );
                }
              }}

              style={styles.favoriteButton}
            >
              <Ionicons
                name={
                  isFavorite
                    ? "star"
                    : "star-outline"
                }

                size={23}

                color={colors.accent}
              />
            </Pressable>
          )}
        </View>
      ) : (
        <Text
          style={[
            styles.hint,
            {
              color:
                colors.secondaryText,
            },
          ]}
        >
          Select a musical symbol to begin.
        </Text>
      )}

      <AnnotationSettingSlider
        label={isHairpinGlyph(selectedSymbol?.id) ? "Opening height" : isSpanGlyph(selectedSymbol?.id) ? spanSizeLabel(selectedSymbol?.id) : "Symbol size"}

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

      {isHairpinGlyph(selectedSymbol?.id) && <AnnotationSettingSlider
        label="Horizontal length"
        value={configuredHairpinLength(settings.hairpinLength) * 100}
        minimumValue={MIN_HAIRPIN_LENGTH * 100}
        maximumValue={100}
        step={0.5}
        displayValue={`${(configuredHairpinLength(settings.hairpinLength) * 100).toFixed(1)}% of page`}
        onChange={length => onChange({...settings, hairpinLength: configuredHairpinLength(length / 100)})}
      />}

      <AnnotationSettingSlider
        label="Opacity"
        value={settings.opacity}
        minimumValue={0.1}
        maximumValue={1}
        step={0.05}
        displayValue={`${Math.round(settings.opacity * 100)}%`}
        onChange={opacity => onChange({...settings, opacity})}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 14,
  },

  section: {
    gap: 8,
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  categoryRow: {
    minHeight: 40,
    paddingHorizontal: 6,

    borderRadius: 7,

    flexDirection: "row",
    alignItems: "center",
  },

  categoryTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },

  selectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  preview: {
    width: 64,
    height: 64,

    borderRadius: 8,

    backgroundColor: "#FFFFFF",

    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  details: {
    flex: 1,
    gap: 4,
  },

  selectedTitle: {
    fontSize: 14,
    fontWeight: "600",
  },

  favoriteButton: {
    width: 44,
    height: 44,

    alignItems: "center",
    justifyContent: "center",
  },

  hint: {
    fontSize: 12,
    lineHeight: 17,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },

  loading: {
    padding: 24,
    gap: 12,
    alignItems: "center",
  },
});
