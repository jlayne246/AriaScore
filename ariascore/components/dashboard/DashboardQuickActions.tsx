
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

type IconName =
  React.ComponentProps<typeof Ionicons>["name"];

interface DashboardQuickActionsProps {
  totalScores: number;
  totalSetlists: number;
  totalPracticeTargets: number;

  onOpenLibrary: () => void;
  onOpenSetlists: () => void;
  onOpenPractice?: () => void;
}

interface QuickActionTileProps {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress?: () => void;
  disabled?: boolean;
}

const QuickActionTile = ({
  icon,
  title,
  subtitle,
  onPress,
  disabled = false,
}: QuickActionTileProps) => {
  const { colors } = useAppTheme();

  const isDisabled =
    disabled || !onPress;

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={isDisabled}
      onPress={onPress}

      accessibilityRole="button"
      accessibilityLabel={
        `${title}, ${subtitle}`
      }
      accessibilityState={{
        disabled: isDisabled,
      }}

      style={[
        styles.tile,
        {
          backgroundColor: colors.surface,
          borderColor: colors.separator,
        },
      ]}
    >
      <Ionicons
        name={icon}
        size={32}
        color={
          isDisabled
            ? colors.disabledText
            : colors.accent
        }
      />

      <View style={styles.tileDetails}>
        <Text
          numberOfLines={1}
          style={[
            styles.tileTitle,
            {
              color: isDisabled
                ? colors.disabledText
                : colors.text,
            },
          ]}
        >
          {title}
        </Text>

        <Text
          numberOfLines={1}
          style={[
            styles.tileSubtitle,
            {
              color: isDisabled
                ? colors.disabledText
                : colors.secondaryText,
            },
          ]}
        >
          {subtitle}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const DashboardQuickActions = ({
  totalScores,
  totalSetlists,
  totalPracticeTargets,
  onOpenLibrary,
  onOpenSetlists,
  onOpenPractice,
}: DashboardQuickActionsProps) => {
  return (
    <View style={styles.container}>
      <QuickActionTile
        icon="library-outline"
        title="Library"
        subtitle={
          `${totalScores} ${
            totalScores === 1
              ? "score"
              : "scores"
          }`
        }
        onPress={onOpenLibrary}
      />

      <QuickActionTile
        icon="list-outline"
        title="Setlists"
        subtitle={
          `${totalSetlists} ${
            totalSetlists === 1
              ? "setlist"
              : "setlists"
          }`
        }
        onPress={onOpenSetlists}
      />

      <QuickActionTile
        icon="timer-outline"
        title="Practice"
        subtitle={
          onOpenPractice
            ? `${totalPracticeTargets} ${totalPracticeTargets === 1 ? "target" : "targets"}`
            : "Coming soon"
        }
        onPress={onOpenPractice}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: 12,
  },

  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 116,

    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,

    paddingHorizontal: 16,
    paddingVertical: 16,

    justifyContent: "space-between",
    gap: 16,
  },

  tileDetails: {
    gap: 4,
  },

  tileTitle: {
    fontSize: 17,
    fontWeight: "600",
  },

  tileSubtitle: {
    fontSize: 13,
  },
});

export default DashboardQuickActions;
