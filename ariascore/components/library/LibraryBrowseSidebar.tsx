
import React, {
  useEffect,
  useState,
} from "react";

import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  LibraryBrowseSelection,
  LibraryCategoryType,
} from "../../utils/library/types";

import {
  LIBRARY_CATEGORY_LABELS,
} from "../../utils/library/types";

import type {
  LibraryCategoryGroups,
} from "../../utils/library/categories";

import {
  BROWSE_GROUPS,
} from "./LibraryBrowseMenu";

interface LibraryBrowseSidebarProps {
  categories: LibraryCategoryGroups;

  value: LibraryBrowseSelection | null;

  totalScores: number;

  onChange: (
    selection: LibraryBrowseSelection | null
  ) => void;

  width?: number;
}

const LibraryBrowseSidebar = ({
  categories,
  value,
  totalScores,
  onChange,
  width = 260,
}: LibraryBrowseSidebarProps) => {
  const { colors } = useAppTheme();

  const [expandedGroups, setExpandedGroups] =
    useState<LibraryCategoryType[]>(
      value ? [value.type] : []
    );

  const selectedType = value?.type;

  /*
   * Expand the selected group when the selection
   * changes externally, e.g. through BrowseMenu.
   */
  useEffect(() => {
    if (!selectedType) return;

    setExpandedGroups(previous =>
      previous.includes(selectedType)
        ? previous
        : [...previous, selectedType]
    );
  }, [selectedType]);

  const toggleGroup = (
    type: LibraryCategoryType
  ) => {
    setExpandedGroups(previous =>
      previous.includes(type)
        ? previous.filter(
            group => group !== type
          )
        : [...previous, type]
    );
  };

  return (
    <View
      style={[
        styles.container,
        {
          width,
          backgroundColor: colors.background,
          borderRightColor: colors.separator,
        },
      ]}
    >
      <View style={styles.header}>
        <Text
          style={[
            styles.heading,
            {
              color: colors.text,
            },
          ]}
        >
          Browse
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={
          styles.scrollContent
        }
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          activeOpacity={0.65}
          onPress={() => onChange(null)}
          accessibilityRole="radio"
          accessibilityState={{
            checked: value === null,
          }}
          style={[
            styles.allScoresRow,
            value === null && {
              backgroundColor:
                colors.selectedBackground,
            },
          ]}
        >
          <Ionicons
            name="library-outline"
            size={20}
            color={
              value === null
                ? colors.accent
                : colors.secondaryText
            }
          />

          <Text
            style={[
              styles.allScoresLabel,
              {
                color:
                  value === null
                    ? colors.accent
                    : colors.text,
              },
            ]}
          >
            All Categories
          </Text>

          <Text
            style={[
              styles.count,
              {
                color:
                  value === null
                    ? colors.accent
                    : colors.secondaryText,
              },
            ]}
          >
            {totalScores}
          </Text>
        </TouchableOpacity>

        <View
          style={[
            styles.separator,
            {
              backgroundColor:
                colors.separator,
            },
          ]}
        />

        {BROWSE_GROUPS.map(group => {
          const expanded =
            expandedGroups.includes(
              group.type
            );

          const active =
            value?.type === group.type;

          const options =
            categories[group.type];

          return (
            <View
              key={group.type}
              style={styles.group}
            >
              <TouchableOpacity
                activeOpacity={0.65}
                onPress={() =>
                  toggleGroup(group.type)
                }
                accessibilityRole="button"
                accessibilityState={{
                  expanded,
                }}
                style={styles.groupHeader}
              >
                <Ionicons
                  name={group.icon}
                  size={18}
                  color={
                    active
                      ? colors.accent
                      : colors.secondaryText
                  }
                />

                <Text
                  numberOfLines={1}
                  style={[
                    styles.groupTitle,
                    {
                      color: active
                        ? colors.accent
                        : colors.text,
                    },
                  ]}
                >
                  {
                    LIBRARY_CATEGORY_LABELS[
                      group.type
                    ]
                  }
                </Text>

                <Ionicons
                  name={
                    expanded
                      ? "chevron-down"
                      : "chevron-forward"
                  }
                  size={15}
                  color={
                    colors.secondaryText
                  }
                />
              </TouchableOpacity>

              {expanded && (
                <View
                  style={styles.categoryList}
                >
                  {options.map(category => {
                    const selected =
                      value?.type ===
                        group.type &&
                      value.value ===
                        category.value;

                    return (
                      <TouchableOpacity
                        key={category.value}
                        activeOpacity={0.65}
                        accessibilityRole="radio"
                        accessibilityState={{
                          checked: selected,
                        }}
                        onPress={() =>
                          onChange({
                            type:
                              category.type,
                            value:
                              category.value,
                          })
                        }
                        style={[
                          styles.categoryRow,
                          selected && {
                            backgroundColor:
                              colors.selectedBackground,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.categoryLabel,
                            {
                              color: selected
                                ? colors.accent
                                : colors.text,
                              fontWeight: selected
                                ? "600"
                                : "400",
                            },
                          ]}
                        >
                          {category.label}
                        </Text>

                        <Text
                          style={[
                            styles.count,
                            {
                              color: selected
                                ? colors.accent
                                : colors.secondaryText,
                            },
                          ]}
                        >
                          {category.count}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  {options.length === 0 && (
                    <Text
                      style={[
                        styles.emptyText,
                        {
                          color:
                            colors.tertiaryText,
                        },
                      ]}
                    >
                      No categories
                    </Text>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexShrink: 0,
    borderRightWidth:
      StyleSheet.hairlineWidth,
  },

  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },

  heading: {
    fontSize: 17,
    fontWeight: "600",
  },

  closeButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },

  scrollContent: {
    paddingHorizontal: 10,
    paddingBottom: 24,
  },

  allScoresRow: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 9,
    paddingHorizontal: 10,
    gap: 9,
  },

  allScoresLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 8,
    marginHorizontal: 6,
  },

  group: {
    marginBottom: 4,
  },

  groupHeader: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 8,
  },

  groupTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },

  categoryList: {
    paddingLeft: 12,
    paddingBottom: 6,
  },

  categoryRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },

  categoryLabel: {
    flex: 1,
    fontSize: 14,
  },

  count: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },

  emptyText: {
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});

export default LibraryBrowseSidebar;
