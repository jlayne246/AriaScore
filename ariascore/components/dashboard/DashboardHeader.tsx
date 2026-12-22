
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import DashboardMenu, {
  type DashboardMenuAction,
} from "./DashboardMenu";

interface DashboardHeaderProps {
  onImport: () => void;
  importMenu?: React.ReactNode;

  onSelectMenuAction: (
    action: DashboardMenuAction
  ) => void;

  importing?: boolean;
}

const DashboardHeader = ({
  onImport,
  importMenu,
  onSelectMenuAction,
  importing = false,
}: DashboardHeaderProps) => {
  const { colors } = useAppTheme();

  const insets =
    useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            colors.background,

          paddingTop:
            insets.top + 6,

          paddingLeft:
            Math.max(16, insets.left),

          paddingRight:
            Math.max(16, insets.right),
        },
      ]}
    >
      <View style={styles.toolbar}>
        <Text
          numberOfLines={1}
          style={[
            styles.title,
            {
              color: colors.text,
            },
          ]}
        >
          AriaScore
        </Text>

        <View style={styles.actions}>
          {importMenu ?? (
          <TouchableOpacity
            activeOpacity={0.7}

            accessibilityRole="button"
            accessibilityLabel="Import score"

            accessibilityState={{
              disabled: importing,
              busy: importing,
            }}

            disabled={importing}
            onPress={onImport}

            style={[
              styles.actionButton,

              importing && {
                opacity: 0.4,
              },
            ]}
          >
            <Ionicons
              name="add-outline"
              size={30}
              color={colors.accent}
            />
          </TouchableOpacity>
          )}

          <DashboardMenu
            onSelect={onSelectMenuAction}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 6,
  },

  toolbar: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: "600",
    letterSpacing: -0.5,
  },

  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  actionButton: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default DashboardHeader;
