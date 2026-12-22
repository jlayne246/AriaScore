
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

interface DashboardEmptyStateProps {
  onImport: () => void;
  importMenu?: React.ReactNode;
  onOpenLibrary: () => void;

  importing?: boolean;
}

const DashboardEmptyState = ({
  onImport,
  importMenu,
  onOpenLibrary,
  importing = false,
}: DashboardEmptyStateProps) => {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.separator,
        },
      ]}
    >
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor:
              colors.accentVeryLight,
          },
        ]}
      >
        <Ionicons
          name="library-outline"
          size={38}
          color={colors.accent}
        />
      </View>

      <Text
        style={[
          styles.title,
          {
            color: colors.text,
          },
        ]}
      >
        Your music, in one place.
      </Text>

      <Text
        style={[
          styles.description,
          {
            color: colors.secondaryText,
          },
        ]}
      >
        Import your first score to start
        building your music library.
      </Text>

      {importMenu ?? (
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={importing}
        onPress={onImport}

        accessibilityRole="button"
        accessibilityState={{
          disabled: importing,
          busy: importing,
        }}

        style={[
          styles.importButton,
          {
            backgroundColor: colors.accent,
            opacity: importing ? 0.7 : 1,
          },
        ]}
      >
        {importing ? (
          <ActivityIndicator
            size="small"
            color={colors.onAccent}
          />
        ) : (
          <Ionicons
            name="add-outline"
            size={23}
            color={colors.onAccent}
          />
        )}

        <Text
          style={[
            styles.importButtonText,
            {
              color: colors.onAccent,
            },
          ]}
        >
          {importing
            ? "Importing..."
            : "Import a Score"}
        </Text>
      </TouchableOpacity>
      )}

      <TouchableOpacity
        onPress={onOpenLibrary}
        activeOpacity={0.7}
        accessibilityRole="button"

        style={styles.libraryButton}
      >
        <Text
          style={[
            styles.libraryButtonText,
            {
              color: colors.accent,
            },
          ]}
        >
          Browse Library
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",

    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,

    paddingHorizontal: 24,
    paddingVertical: 32,

    gap: 14,
  },

  iconContainer: {
    width: 76,
    height: 76,

    borderRadius: 22,

    alignItems: "center",
    justifyContent: "center",

    marginBottom: 4,
  },

  title: {
    fontSize: 22,
    fontWeight: "600",
    textAlign: "center",
  },

  description: {
    maxWidth: 340,
    fontSize: 15,
    lineHeight: 23,
    textAlign: "center",
  },

  importButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",

    minHeight: 48,

    paddingHorizontal: 22,
    paddingVertical: 12,

    borderRadius: 12,
    marginTop: 6,
    gap: 8,
  },

  importButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },

  libraryButton: {
    minHeight: 44,
    justifyContent: "center",
  },

  libraryButtonText: {
    fontSize: 14,
    fontWeight: "500",
  },
});

export default DashboardEmptyState;
