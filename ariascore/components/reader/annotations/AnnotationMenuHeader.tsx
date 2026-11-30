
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
  AnnotationIcon,
} from "./constants";

interface Props {
  title: string;

  icon?: AnnotationIcon;

  backLabel?: string;

  onBack?: () => void;
}

export default function AnnotationMenuHeader({
  title,
  icon = "pencil-outline",
  backLabel = "Back",
  onBack,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          borderBottomColor:
            colors.separator,
        },
      ]}
    >
      {!!onBack && (
        <Pressable
          accessibilityRole="button"

          accessibilityLabel={
            backLabel
          }

          onPress={onBack}

          style={styles.backButton}
        >
          <Ionicons
            name="chevron-back"
            size={22}
            color={colors.accent}
          />
        </Pressable>
      )}

      <Text
        numberOfLines={1}

        accessibilityRole="header"

        style={[
          styles.title,
          {
            color: colors.text,
          },
        ]}
      >
        {title}
      </Text>

      <MaterialCommunityIcons
        name={icon}
        size={21}
        color={colors.accent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 6,

    flexDirection: "row",
    alignItems: "center",
    gap: 10,

    borderBottomWidth:
      StyleSheet.hairlineWidth,
  },

  backButton: {
    width: 36,
    height: 40,
    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",

    marginLeft: -6,
  },

  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
  },
});
