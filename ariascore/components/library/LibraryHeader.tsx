
import React, { ReactNode } from "react";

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

interface LibraryHeaderProps {
  title?: string;

  onBack: () => void;
  onImport: () => void;
  importMenu?: React.ReactNode;
  onToggleSearch: () => void;

  searchOpen?: boolean;

  browseMenu?: ReactNode;
  sortMenu?: ReactNode;
  filterMenu?: ReactNode;
}

const LibraryHeader = ({
  title = "Library",
  onBack,
  onImport,
  importMenu,
  onToggleSearch,
  searchOpen = false,
  browseMenu,
  sortMenu,
  filterMenu,
}: LibraryHeaderProps) => {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          backgroundColor: colors.background,
        },
      ]}
    >
      <View style={styles.toolbar}>
        <TouchableOpacity
          style={styles.action}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons
            name="chevron-back"
            size={26}
            color={colors.accent}
          />
        </TouchableOpacity>

        <Text
          numberOfLines={1}
          style={[
            styles.title,
            { color: colors.text },
          ]}
        >
          {title}
        </Text>

        <View style={styles.actions}>
          {browseMenu}

          <TouchableOpacity
            style={[
              styles.action,
              searchOpen && {
                backgroundColor:
                  colors.selectedBackground,
              },
            ]}
            onPress={onToggleSearch}
            accessibilityRole="button"
            accessibilityLabel={
              searchOpen
                ? "Close search"
                : "Search library"
            }
          >
            <Ionicons
              name={
                searchOpen
                  ? "close"
                  : "search-outline"
              }
              size={23}
              color={
                searchOpen
                  ? colors.accent
                  : colors.text
              }
            />
          </TouchableOpacity>

          {sortMenu}

          {filterMenu}

          {importMenu ?? (
          <TouchableOpacity
            style={styles.action}
            onPress={onImport}
            accessibilityRole="button"
            accessibilityLabel="Import score"
          >
            <Ionicons
              name="add"
              size={28}
              color={colors.accent}
            />
          </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },

  toolbar: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
  },

  title: {
    flex: 1,
    fontSize: 24,
    fontWeight: "600",
    marginLeft: 4,
  },

  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  action: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default LibraryHeader;
