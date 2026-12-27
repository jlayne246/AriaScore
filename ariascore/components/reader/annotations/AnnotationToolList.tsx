
import React from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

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

import { isQuickDrawingTool } from "../../../src/services/annotations/toolSelection";

import {
  ANNOTATION_TOOLS,
  type AnnotationToolDefinition,
} from "./constants";

interface Props {
  activeTool: AnnotationTool;
  followedByClearActions?: boolean;

  editing?: boolean;

  visible: boolean;

  palmRejection: boolean;

  onActivate: (
    tool: AnnotationTool
  ) => void;

  onConfigure: (
    tool: AnnotationTool
  ) => void;

  onToggleVisibility?: () => void;

  onTogglePalmRejection: () => void;
}

interface ToolRowProps {
  tool: AnnotationToolDefinition;
  selected: boolean;
  onActivate: () => void;
  onConfigure: () => void;
}

function ToolRow({
  tool,
  selected,
  onActivate,
  onConfigure,
}: ToolRowProps) {
  const { colors } = useAppTheme();

  const quick = isQuickDrawingTool(tool.id);

  return (
    <View style={[styles.toolRow, selected && { backgroundColor: colors.selectedBackground }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={quick ? `Use ${tool.label}` : `Configure ${tool.label}`}
        accessibilityState={{ selected }}
        onPress={quick ? onActivate : onConfigure}
        style={styles.primaryAction}
      >
        <MaterialCommunityIcons name={tool.icon} size={23} color={colors.accent} />
        <View style={styles.details}>
          <Text style={[styles.toolTitle, { color: colors.text }]}>{tool.label}</Text>
          <Text numberOfLines={2} style={[styles.description, { color: colors.secondaryText }]}>{tool.description}</Text>
        </View>
        {selected && <Ionicons name="checkmark" size={17} color={colors.accent} />}
        {!quick && <Ionicons name="chevron-forward" size={18} color={colors.secondaryText} />}
      </Pressable>
      {quick && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Configure ${tool.label}`} onPress={onConfigure} style={styles.configurationButton}>
          <Ionicons name="settings-outline" size={21} color={colors.accent}/>
        </Pressable>
      )}
    </View>
  );
}

export default function AnnotationToolList({
  activeTool,
  followedByClearActions = false,

  editing = false,

  visible,

  palmRejection,

  onActivate,
  onConfigure,

  onToggleVisibility,

  onTogglePalmRejection,
}: Props) {
  const { colors } = useAppTheme();

  const renderGroup = (
    group: "drawing" | "markup"
  ) =>
    ANNOTATION_TOOLS
      .filter(
        tool => tool.group === group
      )
      .map(tool => (
        <ToolRow
            key={tool.id}
            tool={tool}
            selected={
                editing &&
                activeTool === tool.id
            }
            onActivate={() => onActivate(tool.id)}
            onConfigure={() =>
                onConfigure(tool.id)
            }
        />
      ));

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

  const section = (label: string) => (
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

  return (
    <View style={[styles.container, followedByClearActions && styles.continuedContainer]}>
      {section("Drawing Tools")}

      {renderGroup("drawing")}

      {divider}

      {section("Score Markup")}

      {renderGroup("markup")}

      {divider}

      {section("Annotation Settings")}

      {!!onToggleVisibility && (
        <Pressable
          accessibilityRole="button"

          onPress={
            onToggleVisibility
          }

          style={styles.utilityRow}
        >
          <Ionicons
            name={
              visible
                ? "eye-off-outline"
                : "eye-outline"
            }

            size={22}

            color={colors.accent}
          />

          <Text
            style={[
              styles.utilityLabel,
              {
                color: colors.text,
              },
            ]}
          >
            {visible
              ? "Hide annotations"
              : "Show annotations"}
          </Text>
        </Pressable>
      )}

      <Pressable
        accessibilityRole="switch"

        accessibilityState={{
          checked: palmRejection,
        }}

        onPress={
          onTogglePalmRejection
        }

        style={styles.utilityRow}
      >
        <MaterialCommunityIcons
          name="hand-back-right-outline"

          size={22}

          color={colors.accent}
        />

        <Text
          style={[
            styles.utilityLabel,

            {
              color: colors.text,
            },
          ]}
        >
          Palm rejection
        </Text>

        {palmRejection && (
          <Ionicons
            name="checkmark"
            size={19}
            color={colors.accent}
          />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 8,
    gap: 2,
  },

  continuedContainer: {paddingBottom:0},

  sectionLabel: {
    fontSize: 11,
    fontWeight: "600",

    textTransform: "uppercase",
    letterSpacing: 0.5,

    paddingHorizontal: 10,

    paddingTop: 8,
    paddingBottom: 4,
  },

  toolRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    borderRadius: 8,
  },

  primaryAction: {
    flex: 1,

    minHeight: 56,

    flexDirection: "row",
    alignItems: "center",

    paddingHorizontal: 10,
    paddingVertical: 8,

    borderRadius: 8,

    gap: 10,
  },

  details: {
    flex: 1,
    gap: 3,
  },

  toolTitle: {
    fontSize: 14,
    fontWeight: "600",
  },

  description: {
    fontSize: 11,
    lineHeight: 15,
  },

  configurationButton: {
    width: 44,
    height: 48,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",
  },

  utilityRow: {
    minHeight: 46,

    flexDirection: "row",
    alignItems: "center",

    paddingHorizontal: 10,

    borderRadius: 8,

    gap: 12,
  },

  utilityLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },

  divider: {
    height: StyleSheet.hairlineWidth,

    marginHorizontal: 10,
    marginVertical: 6,
  },
});
