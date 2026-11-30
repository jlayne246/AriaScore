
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

import {
  symbolsById,
} from "../../../src/services/annotations/symbols";

import type {
  DrawingSettings,
} from "../../../src/services/annotations/types";

export interface SymbolDragPreview {
  x: number;
  y: number;
  character: string;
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

  panelRef: React.RefObject<View | null>;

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
    settings.glyph === id;

  const options: DrawingSettings = {
    ...settings,
    glyph: id,
  };

  const updatePreview = () => {
    const bounds = boundsRef.current;

    if (
      !dragging.current ||
      !bounds
    ) {
      return;
    }

    onPreviewChange({
      x:
        pointerRef.current.x -
        bounds.x,

      y:
        pointerRef.current.y -
        bounds.y,

      character: symbol.character,

      size: options.width,

      color: options.color,
    });
  };

  const drag = Gesture.Pan()
    .activateAfterLongPress(220)
    .maxPointers(1)
    .runOnJS(true)

    .onStart(event => {
      const gestureId =
        ++gestureIdRef.current;

      boundsRef.current = null;

      dragging.current =
        !!onDrop &&
        (
          !palmRejection ||
          event.pointerType ===
            PointerType.STYLUS
        );

      pointerRef.current = {
        x: event.absoluteX,
        y: event.absoluteY,
      };

      if (!dragging.current) {
        return;
      }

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

      style={styles.tile}
    >
      <Text
        style={[
          styles.glyph,

          {
            color: selected
              ? colors.accent
              : colors.text,
          },
        ]}
      >
        {symbol.character}
      </Text>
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

  tile: {
    flexBasis: "18%",

    minHeight: 50,

    borderRadius: 8,

    borderWidth:
      StyleSheet.hairlineWidth,

    alignItems: "center",
    justifyContent: "center",
  },

  glyph: {
    fontFamily: "Bravura",

    fontSize: 28,
    lineHeight: 42,

    includeFontPadding: false,

    textAlign: "center",
  },
});
