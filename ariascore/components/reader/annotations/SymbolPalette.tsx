import type { ViewInstance } from "react-native";

import React, {
  useRef,
} from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import {
  Gesture,
  GestureDetector,
  PointerType,
} from "react-native-gesture-handler";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import { isSpanGlyph } from "../../../src/services/annotations/musicalSpans";

import {
  symbolsById,
} from "../../../src/services/annotations/symbols";

import type {
  DrawingSettings,
} from "../../../src/services/annotations/types";

import MusicalGlyph
  from "../../../src/services/annotations/MusicalGlyph";

import { useMemo } from "react";

export interface SymbolDragPreview {
  x: number;
  y: number;
  glyph: string;
  size: number;
  color: string;
}

interface PanelBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Props {
  ids: string[];

  settings: DrawingSettings;
  highlightedGlyph?: string;

  panelRef: React.RefObject<ViewInstance | null>;

  palmRejection: boolean;

  onSelect: (glyph: string) => void;

  onPreviewChange: (
    preview: SymbolDragPreview | undefined
  ) => void;

  onDrop?: (
    x: number,
    y: number,
    settings: DrawingSettings
  ) => void | Promise<void>;
}

interface TileProps extends Omit<Props, "ids"> {
  id: string;
}

function SymbolTile({
  id,
  settings,
  highlightedGlyph,
  panelRef,
  palmRejection,
  onSelect,
  onPreviewChange,
  onDrop,
}: TileProps) {
  const { colors } = useAppTheme();

  const dragging = useRef(false);

  const boundsRef =
    useRef<PanelBounds | null>(null);

  const pointerRef = useRef({
    x: 0,
    y: 0,
  });

  const gestureIdRef = useRef(0);

  const symbol = symbolsById.get(id);

  if (!symbol) {
    return null;
  }

  const selected =
    highlightedGlyph === id;
  const isSpan = isSpanGlyph(id);

  const options: DrawingSettings = {
    ...settings,
    glyph: id,
    spanLength: id === settings.glyph ? settings.spanLength : undefined,
  };

  const updatePreview = () => {
    if (!dragging.current) {
      return;
    }

    onPreviewChange({
      x: pointerRef.current.x,

      y: pointerRef.current.y,

      glyph: id,

      size: options.width,

      color: options.color,
    });
  };

  const drag = Gesture.Pan()
    .activateAfterLongPress(150)
    .maxPointers(1)
    .runOnJS(true)

    .onStart(event => {
      const gestureId =
        ++gestureIdRef.current;

      boundsRef.current = null;

      dragging.current = !!onDrop;

      pointerRef.current = {
        x: event.absoluteX,
        y: event.absoluteY,
      };

      if (!dragging.current) {
        return;
      }

      updatePreview();

      panelRef.current?.measureInWindow(
        (x, y, width, height) => {
          if (
            !dragging.current ||
            gestureId !==
              gestureIdRef.current
          ) {
            return;
          }

          boundsRef.current = {
            x,
            y,
            width,
            height,
          };

          updatePreview();
        }
      );
    })

    .onUpdate(event => {
      if (!dragging.current) {
        return;
      }

      pointerRef.current = {
        x: event.absoluteX,
        y: event.absoluteY,
      };

      updatePreview();
    })

    .onEnd(event => {
      const bounds = boundsRef.current;

      if (
        !dragging.current ||
        !bounds ||
        !onDrop
      ) {
        return;
      }

      const insidePanel =
        event.absoluteX >= bounds.x &&
        event.absoluteX <=
          bounds.x + bounds.width &&
        event.absoluteY >= bounds.y &&
        event.absoluteY <=
          bounds.y + bounds.height;

      if (insidePanel) {
        return;
      }

      void onDrop(
        event.absoluteX,
        event.absoluteY,
        options
      );
    })

    .onFinalize(() => {
      if (dragging.current) {
        onPreviewChange(undefined);
      }

      dragging.current = false;

      boundsRef.current = null;

      gestureIdRef.current += 1;
    });

  const tile = (
    <Pressable
      accessibilityRole="button"

      accessibilityLabel={
        symbol.label
      }

      accessibilityState={{
        selected,
      }}

      onPress={() =>
        onSelect(id)
      }

      style={[
        styles.tile,
        isSpan && styles.spanTile,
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
        glyph={id}
        size={isSpan ? 42 : 28}
        color={
          selected
            ? colors.accent
            : colors.text
        }
      />
      {isSpan && <Text numberOfLines={2} style={[styles.spanLabel, {color: selected ? colors.accent : colors.text}]}>{symbol.label}</Text>}
    </Pressable>
  );

  return onDrop ? (
    <GestureDetector gesture={drag}>
      {tile}
    </GestureDetector>
  ) : tile;
}

export default function SymbolPalette({
  ids,
  ...props
}: Props) {
  return (
    <View style={styles.grid}>
      {ids.map(id => (
        <SymbolTile
          key={id}
          id={id}
          {...props}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },

  spanTile: { flexBasis: "30%", minHeight: 76, paddingHorizontal: 3, paddingVertical: 4 },
  spanLabel: { fontSize: 10, textAlign: "center", marginTop: 3 },

  tile: {
    flexBasis: "18%",

    minHeight: 50,

    borderRadius: 8,

    borderWidth:
      StyleSheet.hairlineWidth,

    alignItems: "center",
    justifyContent: "center",
  },
});
