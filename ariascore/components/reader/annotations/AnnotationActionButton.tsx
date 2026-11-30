
import React from "react";

import {
  Pressable,
  Text,
  StyleSheet,
} from "react-native";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

interface Props {
  label: string;

  disabled?: boolean;

  onPress: () => void;
}

export default function AnnotationActionButton({
  label,
  disabled = false,
  onPress,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"

      accessibilityState={{
        disabled,
      }}

      disabled={disabled}

      onPress={onPress}

      style={[styles.button, {backgroundColor: disabled ? colors.accentLight : colors.accent}]}
    >
      <Text
        style={[
          styles.label,
          {
            color: disabled
              ? colors.disabledText
              : colors.onAccent,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    borderRadius: 9,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
  },
});
