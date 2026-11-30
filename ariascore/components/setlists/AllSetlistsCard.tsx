
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

interface Props {
  count: number;
  onPress: () => void;
}

export default function AllSetlistsCard({
  count,
  onPress,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`All Setlists, ${count} setlists`}
      style={[
        styles.card,
        {
          backgroundColor:
            colors.selectedBackground,
          borderColor: colors.border,
        },
      ]}
    >
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Ionicons
          name="layers-outline"
          size={26}
          color={colors.accent}
        />
      </View>

      <View style={styles.details}>
        <Text
          style={[
            styles.title,
            {
              color: colors.text,
            },
          ]}
        >
          All Setlists
        </Text>

        <Text
          style={[
            styles.count,
            {
              color: colors.secondaryText,
            },
          ]}
        >
          {count}{" "}
          {count === 1 ? "setlist" : "setlists"}
        </Text>
      </View>

      <Ionicons
        name="chevron-forward"
        size={20}
        color={colors.secondaryText}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 12,
    marginBottom: 16,
  },

  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  details: {
    flex: 1,
    gap: 4,
  },

  title: {
    fontSize: 17,
    fontWeight: "600",
  },

  count: {
    fontSize: 13,
  },
});
