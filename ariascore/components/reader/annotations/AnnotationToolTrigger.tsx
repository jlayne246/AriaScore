
import React from "react";

import {
  View,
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
  DrawingSettings,
} from "../../../src/services/annotations/types";

import {
  getAnnotationTool,
} from "./constants";

interface Props {
  settings: DrawingSettings;

  editing?: boolean;

  editingSelected?: boolean;
}

export default function AnnotationToolTrigger({
  settings,

  editing = false,

  editingSelected = false,
}: Props) {
  const { colors } = useAppTheme();

  const activeTool =
    getAnnotationTool(settings.tool);

  if (editingSelected) {
    return (
      <View
        style={[
          styles.activeTrigger,
          {
            backgroundColor:
              colors.surfaceSecondary,
          },
        ]}
      >
        <View style={styles.iconGroup}>
          <MaterialCommunityIcons
            name="tune"
            size={23}
            color={colors.accent}
          />

          <Ionicons
            name="chevron-down"
            size={16}
            color={colors.accent}
          />
        </View>
      </View>
    );
  }

  if (!editing) {
    return (
      <View style={styles.trigger}>
        <Ionicons
          name="create-outline"
          size={24}
          color={colors.accent}
        />
      </View>
    );
  }

  const showColour =
    settings.tool !== "eraser";

  return (
    <View
      style={[
        styles.activeTrigger,

        {
          backgroundColor:
            colors.surfaceSecondary,
        },
      ]}
    >
      <View style={styles.iconGroup}>
        <View style={[styles.toolIcon, showColour && { paddingBottom: 4 }]}>
          <MaterialCommunityIcons
            name={activeTool.icon}
            size={23}
            color={colors.accent}
          />

          {showColour && (
            <View
              style={[
                styles.indicator,
                {
                  backgroundColor:
                    settings.color,
                },
              ]}
            />
          )}
        </View>

        <Ionicons
          name="chevron-down"
          size={16}
          color={colors.accent}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",
  },

  activeTrigger: {
    width: 58,
    height: 44,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",
  },

  iconGroup: {
    flexDirection: "row",

    alignItems: "center",
    justifyContent: "center",

    gap: 4,
  },

  toolIcon: {
    width: 26,
    height: 32,

    alignItems: "center",
    justifyContent: "center",
  },

  indicator: {
    position: "absolute",

    bottom: 0,

    width: 20,
    height: 3,

    borderRadius: 2,
  },
});
