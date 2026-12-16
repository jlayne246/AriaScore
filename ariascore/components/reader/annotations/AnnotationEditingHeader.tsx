
import React from "react";

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  Ionicons,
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
  layersMenu?: React.ReactNode;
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

type Icon = keyof typeof Ionicons.glyphMap;

export default function AnnotationEditingHeader({
  tool,

  toolMenu,
  layersMenu,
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

  // Toolbar controls

  const renderButton = (
    icon: Icon,
    label: string,
    onPress: () => void,
    disabled = false
  ) => (
    <Pressable
      accessibilityRole="button"

      accessibilityLabel={label}

      accessibilityState={{
        disabled,
      }}

      disabled={disabled}

      onPress={onPress}

      style={[
        styles.button,

        disabled &&
          styles.disabledButton,
      ]}
    >
      <Ionicons
        name={icon}

        size={24}

        color={colors.accent}
      />
    </Pressable>
  );

  // Contextual title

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
          )?.label ??
          "Musical symbol";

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
  } else {
    switch (tool) {
        case "symbol":
        title = "Place symbol";
        subtitle = "Tap the score";
        break;

        case "text":
        title = "Place text";
        subtitle = "Tap the score";
        break;

        case "link":
        title = "Place link";
        subtitle = "Tap the score";
        break;
    }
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

        {/* Left: Session controls */}

        <View style={styles.group}>
          {!!onCancel &&
            renderButton(
              "close",
              "Cancel annotation edits",
              onCancel
            )}

          {renderButton(
            "arrow-undo-outline",
            "Undo",
            onUndo,
            !canUndo
          )}

          {renderButton(
            "arrow-redo-outline",
            "Redo",
            onRedo,
            !canRedo
          )}
        </View>

        {/* Centre: Contextual information */}

        <View
          pointerEvents="none"

          style={[
            styles.titleContainer,

            {
              backgroundColor:
                colors.surfaceSecondary,
            },
          ]}
        >
          <Text
            accessibilityRole="header"

            numberOfLines={1}

            ellipsizeMode="tail"

            style={[
              styles.title,

              {
                color: colors.text,
              },
            ]}
          >
            {title}

            {!!subtitle && (
              <Text
                style={[
                  styles.subtitle,

                  {
                    color:
                      colors.secondaryText,
                  },
                ]}
              >
                {" · "}
                {subtitle}
              </Text>
            )}
          </Text>
        </View>

        {/* Right: Contextual tools */}

        <View style={styles.group}>
          {layersMenu}
          {editingObject
            ? selectedToolMenu ??
              toolMenu
            : toolMenu}

          {editingObject &&
            !!onDeleteSelected &&
            renderButton(
              "trash-outline",
              "Delete selected annotation",
              onDeleteSelected
            )}

          {renderButton(
            "checkmark",
            "Save annotations",
            onDone
          )}
        </View>
      </View>

      {/* Link destination controls */}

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

              style={[
                styles.pageLinkButton,

                {
                  backgroundColor:
                    colors.surfaceSecondary,
                },
              ]}
            >
              <Ionicons
                name="link-outline"

                size={20}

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
    borderBottomWidth: 1,
  },

  header: {
    flexDirection: "row",

    alignItems: "center",

    paddingHorizontal: 8,
    paddingBottom: 6,

    minHeight: 53,

    gap: 6,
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

  disabledButton: {
    opacity: 0.35,
  },

  titleContainer: {
    flex: 1,

    minWidth: 0,

    minHeight: 36,

    borderRadius: 8,

    paddingHorizontal: 8,
    paddingVertical: 6,

    alignItems: "center",

    justifyContent: "center",
  },

  title: {
    fontSize: 15,

    fontWeight: "600",

    textAlign: "center",
  },

  subtitle: {
    fontSize: 14,

    fontWeight: "400",
  },

  linkRow: {
    flexDirection: "row",

    alignItems: "center",

    paddingHorizontal: 8,
    paddingVertical: 4,

    gap: 6,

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

    gap: 6,

    paddingHorizontal: 10,

    minHeight: 36,

    borderRadius: 8,
  },

  pageLinkLabel: {
    fontSize: 13,

    fontWeight: "600",
  },
});
