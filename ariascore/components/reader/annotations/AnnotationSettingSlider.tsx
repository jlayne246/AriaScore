
import React from "react";

import {
  View,
  Text,
  StyleSheet,
} from "react-native";

import Slider from "@react-native-community/slider";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

interface Props {
  label: string;

  value: number;

  minimumValue: number;
  maximumValue: number;

  step?: number;

  displayValue?: string;

  disabled?: boolean;

  onChange: (value: number) => void;
}

export default function AnnotationSettingSlider({
  label,
  value,
  minimumValue,
  maximumValue,
  step = 1,
  displayValue,
  disabled = false,
  onChange,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text
          style={[
            styles.label,
            {
              color: colors.text,
            },
          ]}
        >
          {label}
        </Text>

        <Text
          style={[
            styles.value,
            {
              color: disabled
                ? colors.disabledText
                : colors.accent,
            },
          ]}
        >
          {displayValue ??
            Math.round(value)}
        </Text>
      </View>

      <Slider
        accessibilityLabel={label}

        style={styles.slider}

        disabled={disabled}

        value={value}

        minimumValue={minimumValue}
        maximumValue={maximumValue}

        step={step}

        onValueChange={onChange}

        minimumTrackTintColor={
          colors.accent
        }

        maximumTrackTintColor={
          colors.trackInactive
        }

        thumbTintColor={
          disabled
            ? colors.thumbInactive
            : colors.accent
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },

  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  label: {
    fontSize: 13,
    fontWeight: "500",
  },

  value: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },

  slider: {
    width: "100%",
    height: 34,
  },
});
