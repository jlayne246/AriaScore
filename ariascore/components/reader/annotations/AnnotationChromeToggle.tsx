
import React, {
  useEffect,
  useState,
} from "react";

import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import {
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";

import Animated, {
  runOnJS,
  cancelAnimation,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  Ionicons,
  MaterialCommunityIcons,
} from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import type {
  AnnotationTool,
} from "../../../src/services/annotations/types";

type QuickTool =
  | "pen"
  | "highlighter"
  | "eraser";

interface Props {
  visible: boolean;

  onToggle: () => void;

  activeTool: AnnotationTool;

  canUndo: boolean;
  canRedo: boolean;

  onUndo: () => void;
  onRedo: () => void;

  onSelectTool: (
    tool: QuickTool
  ) => void;

  onMoreTools: () => void;
}

const BUTTON_SIZE = 44;
const EDGE_MARGIN = 12;
const MENU_GAP = 8;
const MENU_HEIGHT = 52;

const SPRING_CONFIG = {
  damping: 20,
  stiffness: 240,
  overshootClamping: true,
};

export default function AnnotationChromeToggle({
  visible,

  onToggle,

  activeTool,

  canUndo,
  canRedo,

  onUndo,
  onRedo,

  onSelectTool,

  onMoreTools,
}: Props) {
  const { colors } = useAppTheme();

  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [expanded, setExpanded] =
    useState(false);

  const [layout, setLayout] =
    useState({
      width: 0,
      height: 0,
    });

  const width =
    layout.width || window.width;

  const height =
    layout.height || window.height;

  // Screen boundaries

  const minX =
    EDGE_MARGIN + insets.left;

  const maxX = Math.max(
    minX,

    width -
      BUTTON_SIZE -
      EDGE_MARGIN -
      insets.right
  );

  const minY =
    insets.top + 70;

  const maxY = Math.max(
    minY,

    height -
      BUTTON_SIZE -
      insets.bottom -
      76
  );

  const menuWidth = Math.max(
    1,

    Math.min(
      264,

      width -
        insets.left -
        insets.right -
        EDGE_MARGIN * 2 -
        BUTTON_SIZE -
        MENU_GAP
    )
  );

  // Floating button position

  const x = useSharedValue(maxX);

  const y = useSharedValue(
    Math.max(
      minY,

      Math.min(
        maxY,
        height * 0.5
      )
    )
  );

  const startX =
    useSharedValue(0);

  const startY =
    useSharedValue(0);

  const dragging =
    useSharedValue(false);

  // Clamp position after rotation
  // or a viewport size change.

  useEffect(() => {
    cancelAnimation(x);
    cancelAnimation(y);

    const midpoint =
      (minX + maxX) / 2;

    x.value =
      x.value < midpoint
        ? minX
        : maxX;

    y.value = Math.max(
      minY,
      Math.min(maxY, y.value)
    );

    setExpanded(false);
  }, [
    minX,
    maxX,
    minY,
    maxY,
    x,
    y,
  ]);

  // Never leave the quick menu open
  // when the regular chrome returns.

  useEffect(() => {
    if (visible) {
      setExpanded(false);
    }
  }, [visible]);

  // Menu lifecycle

  const closeQuickActions = () => {
    setExpanded(false);
  };

  const openQuickActions = () => {
    if (!visible) {
      setExpanded(true);
    }
  };

  const handleTap = () => {
    if (expanded) {
      setExpanded(false);
      return;
    }

    onToggle();
  };

  const performAction = (
    action: () => void
  ) => {
    setExpanded(false);
    action();
  };

  const selectQuickTool = (
    tool: QuickTool
  ) => {
    performAction(() => {
      onSelectTool(tool);
    });
  };

  // Drag gesture

  const pan = Gesture.Pan()
    .minDistance(8)
    .maxPointers(1)

    .onStart(() => {
      cancelAnimation(x);
      cancelAnimation(y);

      dragging.value = true;

      startX.value = x.value;
      startY.value = y.value;

      runOnJS(closeQuickActions)();
    })

    .onUpdate(event => {
      x.value = Math.max(
        minX,

        Math.min(
          maxX,

          startX.value +
            event.translationX
        )
      );

      y.value = Math.max(
        minY,

        Math.min(
          maxY,

          startY.value +
            event.translationY
        )
      );
    })

    .onFinalize(() => {
      if (!dragging.value) {
        return;
      }

      dragging.value = false;

      const midpoint =
        (minX + maxX) / 2;

      const destination =
        x.value < midpoint
          ? minX
          : maxX;

      x.value = withSpring(
        destination,
        SPRING_CONFIG
      );
    });

  // Tap gesture

  const tap = Gesture.Tap()
    .maxDistance(8)
    .maxDuration(350)

    .onEnd((_event, success) => {
      if (success) {
        runOnJS(handleTap)();
      }
    });

  // Long press gesture

  const longPress =
    Gesture.LongPress()
      .enabled(!visible)
      .minDuration(350)
      .maxDistance(8)

      .onStart(() => {
        runOnJS(openQuickActions)();
      });

  // Only one gesture can win.

  const gesture = Gesture.Race(
    pan,
    longPress,
    tap
  );

  // Floating button animation

  const buttonAnimatedStyle =
    useAnimatedStyle(() => ({
      transform: [
        {
          translateX: x.value,
        },
        {
          translateY: y.value,
        },
        {
          scale: withSpring(
            dragging.value
              ? 1.08
              : 1,

            SPRING_CONFIG
          ),
        },
      ],

      opacity:
        dragging.value ||
        expanded
          ? 1
          : 0.85,
    }));

  // Position the expanded menu
  // on the inward-facing side.

  const menuAnimatedStyle =
    useAnimatedStyle(() => {
      const midpoint =
        (minX + maxX) / 2;

      const dockedLeft =
        x.value < midpoint;

      const menuX = dockedLeft
        ? x.value +
          BUTTON_SIZE +
          MENU_GAP

        : x.value -
          menuWidth -
          MENU_GAP;

      const menuY = Math.max(
        insets.top + EDGE_MARGIN,

        Math.min(
          height -
            MENU_HEIGHT -
            insets.bottom -
            EDGE_MARGIN,

          y.value +
            (BUTTON_SIZE -
              MENU_HEIGHT) /
              2
        )
      );

      return {
        transform: [
          {
            translateX: menuX,
          },
          {
            translateY: menuY,
          },
        ],
      };
    });

  // Quick-action buttons

  const renderAction = (
    icon: keyof typeof Ionicons.glyphMap,

    label: string,

    action: () => void,

    disabled = false
  ) => (
    <Pressable
      accessibilityRole="button"

      accessibilityLabel={label}

      accessibilityState={{
        disabled,
      }}

      disabled={disabled}

      onPress={() =>
        performAction(action)
      }

      style={[
        styles.actionButton,

        disabled &&
          styles.disabledButton,
      ]}
    >
      <Ionicons
        name={icon}

        size={22}

        color={colors.accent}
      />
    </Pressable>
  );

  const renderTool = (
    tool: QuickTool,

    icon:
      keyof typeof
        MaterialCommunityIcons.glyphMap,

    label: string
  ) => {
    const selected =
      activeTool === tool;

    return (
      <Pressable
        accessibilityRole="button"

        accessibilityLabel={label}

        accessibilityState={{
          selected,
        }}

        onPress={() =>
          selectQuickTool(tool)
        }

        style={[
          styles.actionButton,

          selected && {
            backgroundColor:
              colors.selectedBackground,
          },
        ]}
      >
        <MaterialCommunityIcons
          name={icon}

          size={23}

          color={colors.accent}
        />
      </Pressable>
    );
  };

  return (
    <View
      pointerEvents="box-none"

      onLayout={event => {
        const {
          width,
          height,
        } = event.nativeEvent.layout;

        setLayout(previous =>
          previous.width === width &&
          previous.height === height
            ? previous
            : { width, height }
        );
      }}

      style={styles.overlay}
    >
      {/* Dismiss quick actions
          when tapping outside. */}

      {expanded && !visible && (
        <Pressable
          accessibilityLabel="Dismiss quick actions"

          onPress={
            closeQuickActions
          }

          style={
            StyleSheet.absoluteFillObject
          }
        />
      )}

      {/* Expanded quick-action menu */}

      {expanded && !visible && (
        <Animated.View
          style={[
            styles.quickMenu,

            {
              width: menuWidth,

              backgroundColor:
                colors.readerChrome,

              borderColor:
                colors.separator,
            },

            menuAnimatedStyle,
          ]}
        >
          {renderAction(
            "arrow-undo-outline",
            "Undo",
            onUndo,
            !canUndo
          )}

          {renderAction(
            "arrow-redo-outline",
            "Redo",
            onRedo,
            !canRedo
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

          {renderTool(
            "pen",
            "pen",
            "Switch to pen"
          )}

          {renderTool(
            "highlighter",
            "marker",
            "Switch to highlighter"
          )}

          {renderTool(
            "eraser",
            "eraser",
            "Switch to eraser"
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

          {renderAction(
            "ellipsis-horizontal",
            "More annotation tools",
            onMoreTools
          )}
        </Animated.View>
      )}

      {/* Floating toggle button */}

      <GestureDetector
        gesture={gesture}
      >
        <Animated.View
          accessible

          accessibilityRole="button"

          accessibilityLabel={
            visible
              ? "Hide annotation toolbars"
              : "Show annotation toolbars"
          }

          accessibilityHint={
            visible
              ? "Drag to reposition"
              : "Hold for quick actions, or drag to reposition"
          }

          accessibilityActions={[
            {
              name: "activate",
            },

            ...(!visible
              ? [
                  {
                    name: "quickActions",

                    label:
                      "Show quick actions",
                  },
                ]
              : []),
          ]}

          onAccessibilityAction={
            event => {
              const action =
                event.nativeEvent
                  .actionName;

              if (
                action === "activate"
              ) {
                handleTap();
              }

              if (
                action === "quickActions"
              ) {
                openQuickActions();
              }
            }
          }

          style={[
            styles.button,

            {
              backgroundColor:
                colors.readerChrome,

              borderColor:
                colors.separator,
            },

            buttonAnimatedStyle,
          ]}
        >
          <View
            pointerEvents="none"

            style={
              styles.iconContainer
            }
          >
            <Ionicons
              name={
                expanded
                  ? "close"

                  : visible
                    ? "contract-outline"
                    : "expand-outline"
              }

              size={23}

              color={colors.accent}
            />
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,

    zIndex: 1500,
  },

  button: {
    position: "absolute",

    top: 0,
    left: 0,

    width: BUTTON_SIZE,
    height: BUTTON_SIZE,

    borderRadius:
      BUTTON_SIZE / 2,

    borderWidth: 1,

    alignItems: "center",
    justifyContent: "center",

    zIndex: 2,

    elevation: 6,

    shadowColor: "#000000",

    shadowOffset: {
      width: 0,
      height: 2,
    },

    shadowOpacity: 0.2,

    shadowRadius: 4,
  },

  iconContainer: {
    flex: 1,

    alignItems: "center",

    justifyContent: "center",
  },

  quickMenu: {
    position: "absolute",

    top: 0,
    left: 0,

    height: MENU_HEIGHT,

    flexDirection: "row",

    alignItems: "center",

    paddingHorizontal: 4,

    gap: 1,

    borderRadius: 14,

    borderWidth: 1,

    zIndex: 1,

    elevation: 8,

    shadowColor: "#000000",

    shadowOffset: {
      width: 0,
      height: 3,
    },

    shadowOpacity: 0.2,

    shadowRadius: 6,
  },

  actionButton: {
    flex: 1,

    minWidth: 0,

    height: 44,

    borderRadius: 8,

    alignItems: "center",

    justifyContent: "center",
  },

  disabledButton: {
    opacity: 0.35,
  },

  divider: {
    width: 1,

    height: 24,

    marginHorizontal: 2,
  },
});
