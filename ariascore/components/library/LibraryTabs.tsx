
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  LibraryCollection,
} from "../../utils/library/types";

interface LibraryTabsProps {
  value: LibraryCollection;

  onChange: (
    collection: LibraryCollection
  ) => void;
}

const TABS: {
  value: LibraryCollection;
  label: string;
}[] = [
  {
    value: "all",
    label: "All Scores",
  },
  {
    value: "favourites",
    label: "Favourites",
  },
  {
    value: "recent",
    label: "Recent",
  },
];

const LibraryTabs = ({
  value,
  onChange,
}: LibraryTabsProps) => {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
        },
      ]}
    >
      {TABS.map(tab => {
        const selected =
          value === tab.value;

        return (
          <TouchableOpacity
            key={tab.value}
            activeOpacity={0.7}
            accessibilityRole="tab"
            accessibilityState={{
              selected,
            }}
            onPress={() =>
              onChange(tab.value)
            }
            style={[
              styles.tab,
              {
                backgroundColor: selected
                  ? colors.surfaceSecondary
                  : "transparent",
              },
            ]}
          >
            <Text
              style={[
                styles.label,
                {
                  color: selected
                    ? colors.text
                    : colors.secondaryText,

                  fontWeight: selected
                    ? "600"
                    : "500",
                },
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 6,
  },

  tab: {
    minHeight: 36,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  label: {
    fontSize: 14,
  },
});

export default LibraryTabs;
