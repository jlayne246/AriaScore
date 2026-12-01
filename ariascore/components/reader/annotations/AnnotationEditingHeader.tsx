
import React from "react";

import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import {
  MaterialCommunityIcons,
} from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import {
  symbolsById,
} from "../../../src/services/annotations/symbols";

import type {
  AnnotationObject,
  AnnotationTool,
} from "../../../src/services/annotations/types";

export interface AnnotationEditingHeaderProps {
  tool: AnnotationTool;

  toolMenu: React.ReactNode;
  selectedToolMenu?: React.ReactNode;

  onUndo: () => void;
  onRedo: () => void;

  onDone: () => void;
  onCancel?: () => void;

  canUndo: boolean;
  canRedo: boolean;

  selected?: AnnotationObject;
  onDeleteSelected?: () => void;

  pendingLink?: boolean;
  onFinishPageLink?: () => void;
  onCancelLink?: () => void;

  page?: number;
  totalPages?: number;
}

type Icon =
  keyof typeof MaterialCommunityIcons.glyphMap;

export default function AnnotationEditingHeader({
  tool,

  toolMenu,
  selectedToolMenu,

  onUndo,
  onRedo,

  onDone,
  onCancel,

  canUndo,
  canRedo,

  selected,
  onDeleteSelected,

  pendingLink,
  onFinishPageLink,
  onCancelLink,

  page,
  totalPages,
}: AnnotationEditingHeaderProps) {
  const { colors } = useAppTheme();

  const { width } = useWindowDimensions();

  const compact = width < 480;

  const renderButton = (
    icon: Icon,
    label: string,
    onPress: () => void,
    disabled = false,
    accent = true
  ) => (
    <Pressable
      accessibilityRole="button"

      accessibilityLabel={label}

      accessibilityState={{
        disabled,
      }}

      disabled={disabled}

      onPress={onPress}

      style={styles.button}
    >
      <MaterialCommunityIcons
        name={icon}

        size={23}

        color={
          disabled
            ? colors.disabledText
            : accent
              ? colors.accent
              : colors.secondaryText
        }
      />
    </Pressable>
  );

  const pageLabel =
    page !== undefined &&
    totalPages !== undefined
      ? `Page ${page} of ${totalPages}`
      : undefined;

  let title = "Annotating";

  let subtitle = pageLabel;

  if (pendingLink) {
    title = "Link destination";
  } else if (selected) {
    switch (selected.type) {
      case "symbol":
        title = "Symbol";

        subtitle =
          symbolsById.get(
            selected.glyph
          )?.label ?? "Musical symbol";

        break;

      case "text":
        title = "Text";

        subtitle =
          selected.text.trim() ||
          "Text annotation";

        break;

      case "link":
        title = "Link";

        subtitle =
          `Page ${selected.pageIndex + 1}` +
          ` → ${selected.targetPageIndex + 1}`;

        break;
    }
  } else if (tool === "link") {
    title = "Place link";
    subtitle = "Tap the score";
  }

  const editingObject =
    !!selected && !pendingLink;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            colors.readerChrome,

          borderBottomColor:
            colors.separator,
        },
      ]}
    >
      <View style={styles.header}>
        {/* Session controls */}

        <View style={styles.group}>
          {!!onCancel &&
            renderButton(
              "close",
              "Cancel annotation edits",
              onCancel
            )}

          {renderButton(
            "undo",
            "Undo",
            onUndo,
            !canUndo
          )}

          {renderButton(
            "redo",
            "Redo",
            onRedo,
            !canRedo
          )}
        </View>

        {/* Contextual heading */}

        <View
          pointerEvents="none"
          style={styles.titleContainer}
        >
          <Text
            accessibilityRole="header"

            numberOfLines={1}

            style={[
              styles.title,
              {
                color: colors.text,

                fontSize:
                  compact ? 14 : 16,
              },
            ]}
          >
            {title}
          </Text>

          {/* {!!subtitle && (
            <Text
              numberOfLines={1}

              ellipsizeMode="tail"

              style={[
                styles.subtitle,
                {
                  color:
                    colors.secondaryText,
                },
              ]}
            >
              {subtitle}
            </Text>
          )} */}
        </View>

        {/* Contextual controls */}

        <View style={styles.group}>
          {editingObject
            ? selectedToolMenu ?? toolMenu
            : toolMenu}

          {editingObject &&
            !!onDeleteSelected &&
            renderButton(
              "trash-can-outline",
              "Delete selected annotation",
              onDeleteSelected,
              false,
              false
            )}

          {renderButton(
            "check",
            "Save annotations",
            onDone
          )}
        </View>
      </View>

      {/* Link destination workflow */}

      {!!pendingLink && (
        <View
          style={[
            styles.linkRow,
            {
              borderTopColor:
                colors.separator,
            },
          ]}
        >
          <Text
            style={[
              styles.linkHint,
              {
                color:
                  colors.secondaryText,
              },
            ]}
          >
            Tap the destination on the score
          </Text>

          {!!onFinishPageLink && (
            <Pressable
              accessibilityRole="button"

              accessibilityLabel="Link to this page"

              onPress={onFinishPageLink}

              style={({ pressed }) => [
                styles.pageLinkButton,

                {
                  backgroundColor:
                    pressed
                      ? colors.pressedBackground
                      : colors.selectedBackground,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="link-variant"
                size={17}
                color={colors.accent}
              />

              <Text
                style={[
                  styles.pageLinkLabel,
                  {
                    color: colors.accent,
                  },
                ]}
              >
                This page
              </Text>
            </Pressable>
          )}

          {!!onCancelLink &&
            renderButton(
              "close",
              "Cancel unfinished link",
              onCancelLink
            )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth:
      StyleSheet.hairlineWidth,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 12,
    gap: 8,
  },

  group: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: 2,
  },

  button: {
    width: 44,
    height: 44,
    flexShrink: 0,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",
  },

  titleContainer: {
    flex: 1,

    minWidth: 0,

    alignItems: "center",

    justifyContent: "center",

    gap: 2,

    paddingHorizontal: 4,
  },

  title: {
    fontWeight: "700",

    textAlign: "center",
  },

  subtitle: {
    fontSize: 12,

    textAlign: "center",
  },

  linkRow: {
    flexDirection: "row",

    alignItems: "center",

    paddingHorizontal: 12,

    paddingVertical: 2,

    gap: 8,

    borderTopWidth:
      StyleSheet.hairlineWidth,
  },

  linkHint: {
    flex: 1,

    fontSize: 12,

    lineHeight: 17,
  },

  pageLinkButton: {
    flexDirection: "row",

    alignItems: "center",

    justifyContent: "center",

    gap: 5,

    paddingHorizontal: 12,

    minHeight: 34,

    borderRadius: 8,
  },

  pageLinkLabel: {
    fontSize: 12,

    fontWeight: "600",
  },
});
