
import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  Menu,
  MenuTrigger,
  MenuOptions,
  renderers,
} from "react-native-popup-menu";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  LibraryFilters,
  LibraryCategoryType,
} from "../../utils/library/types";

import type {
  LibraryCategoryGroups,
} from "../../utils/library/categories";

import {
  createEmptyLibraryFilters,
} from "../../utils/library/types";

import {
  getActiveFilterCount,
} from "../../utils/library/filters";

const { Popover } = renderers;

type FilterKey = keyof LibraryFilters;

type IconName =
  React.ComponentProps<typeof Ionicons>["name"];

interface FilterGroup {
  key: FilterKey;
  category: LibraryCategoryType;
  label: string;
  icon: IconName;
}

interface LibraryFilterMenuProps {
  value: LibraryFilters;

  categories: LibraryCategoryGroups;

  onChange: (
    filters: LibraryFilters
  ) => void;
}

const FILTER_GROUPS: FilterGroup[] = [
  {
    key: "creators",
    category: "creator",
    label: "Composers / Editors",
    icon: "people-outline",
  },
  {
    key: "genres",
    category: "genre",
    label: "Genres",
    icon: "musical-notes-outline",
  },
  {
    key: "documentTypes",
    category: "documentType",
    label: "Document Types",
    icon: "documents-outline",
  },
  {
    key: "labels",
    category: "label",
    label: "Labels",
    icon: "pricetags-outline",
  },
  {
    key: "setlists",
    category: "setlist",
    label: "Setlists",
    icon: "list-outline",
  },
];

const LibraryFilterMenu = ({
  value,
  categories,
  onChange,
}: LibraryFilterMenuProps) => {
  const { colors } = useAppTheme();

  const { width, height } =
    useWindowDimensions();

  const [activeGroup, setActiveGroup] =
    useState<FilterGroup | null>(null);

  const [searchQuery, setSearchQuery] =
    useState("");

  const activeCount =
    getActiveFilterCount(value);

  const hasFilters =
    activeCount > 0;

  const handleOpen = () => {
    setActiveGroup(null);
    setSearchQuery("");
  };

  const handleBack = () => {
    setActiveGroup(null);
    setSearchQuery("");
  };

  const handleSelectGroup = (
    group: FilterGroup
  ) => {
    setActiveGroup(group);
    setSearchQuery("");
  };

  const handleToggleValue = (
    key: FilterKey,
    categoryValue: string
  ) => {
    const currentValues = value[key];

    const nextValues =
      currentValues.includes(categoryValue)
        ? currentValues.filter(
            item => item !== categoryValue
          )
        : [
            ...currentValues,
            categoryValue,
          ];

    onChange({
      ...value,
      [key]: nextValues,
    });
  };

  const handleClearGroup = (
    key: FilterKey
  ) => {
    onChange({
      ...value,
      [key]: [],
    });
  };

  const getSelectedLabels = (
    group: FilterGroup
  ): string => {
    return value[group.key]
      .map(selected =>
        categories[group.category].find(
          category =>
            category.value === selected
        )?.label ?? selected
      )
      .join(", ");
  };

  const visibleCategories =
    activeGroup
      ? categories[
          activeGroup.category
        ].filter(category =>
          category.label
            .toLowerCase()
            .includes(
              searchQuery
                .trim()
                .toLowerCase()
            )
        )
      : [];

  const renderGroupList = () => (
    <>
      {FILTER_GROUPS.map(group => {
        const selectedCount =
          value[group.key].length;

        const selected =
          selectedCount > 0;

        return (
          <TouchableOpacity
            key={group.key}
            activeOpacity={0.65}
            onPress={() =>
              handleSelectGroup(group)
            }
            style={styles.groupRow}
          >
            <Ionicons
              name={group.icon}
              size={22}
              color={
                selected
                  ? colors.accent
                  : colors.secondaryText
              }
            />

            <View style={styles.groupContent}>
              <Text
                style={[
                  styles.groupLabel,
                  {
                    color: colors.text,
                  },
                ]}
              >
                {group.label}
              </Text>

              {selected && (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.groupSubtitle,
                    {
                      color:
                        colors.secondaryText,
                    },
                  ]}
                >
                  {getSelectedLabels(group)}
                </Text>
              )}
            </View>

            <Text
              style={[
                styles.selectionCount,
                {
                  color: selected
                    ? colors.accent
                    : colors.tertiaryText,
                },
              ]}
            >
              {selected
                ? selectedCount
                : "All"}
            </Text>

            <Ionicons
              name="chevron-forward"
              size={17}
              color={colors.tertiaryText}
            />
          </TouchableOpacity>
        );
      })}
    </>
  );

  const renderCategoryList = () => {
    if (!activeGroup) return null;

    const selectedValues =
      value[activeGroup.key];

    return (
      <>
        <View
          style={[
            styles.searchField,
            {
              backgroundColor:
                colors.surfaceSecondary,
            },
          ]}
        >
          <Ionicons
            name="search-outline"
            size={18}
            color={colors.secondaryText}
          />

          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search categories..."
            placeholderTextColor={
              colors.tertiaryText
            }
            cursorColor={colors.accent}
            selectionColor={colors.accent}
            autoCorrect={false}
            style={[
              styles.searchInput,
              {
                color: colors.text,
              },
            ]}
          />

          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() =>
                setSearchQuery("")
              }
              accessibilityLabel="Clear category search"
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.tertiaryText}
              />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          onPress={() =>
            handleClearGroup(
              activeGroup.key
            )
          }
          style={styles.categoryRow}
        >
          <Text
            style={[
              styles.categoryLabel,
              {
                color: colors.accent,
                fontWeight: "500",
              },
            ]}
          >
            All {activeGroup.label.toLowerCase()}
          </Text>

          {selectedValues.length === 0 && (
            <Ionicons
              name="checkmark"
              size={21}
              color={colors.accent}
            />
          )}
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

        <ScrollView
          style={{
            maxHeight: Math.min(
              340,
              height * 0.4
            ),
          }}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          {visibleCategories.map(category => {
            const selected =
              selectedValues.includes(
                category.value
              );

            return (
              <TouchableOpacity
                key={category.value}
                activeOpacity={0.65}
                accessibilityRole="checkbox"
                accessibilityState={{
                  checked: selected,
                }}
                onPress={() =>
                  handleToggleValue(
                    activeGroup.key,
                    category.value
                  )
                }
                style={styles.categoryRow}
              >
                <View style={styles.categoryContent}>
                  <Text
                    style={[
                      styles.categoryLabel,
                      {
                        color: selected
                          ? colors.accent
                          : colors.text,
                      },
                    ]}
                  >
                    {category.label}
                  </Text>

                  <Text
                    style={[
                      styles.categoryCount,
                      {
                        color:
                          colors.secondaryText,
                      },
                    ]}
                  >
                    {category.count}{" "}
                    {category.count === 1
                      ? "score"
                      : "scores"}
                  </Text>
                </View>

                {selected && (
                  <Ionicons
                    name="checkmark"
                    size={21}
                    color={colors.accent}
                  />
                )}
              </TouchableOpacity>
            );
          })}

          {visibleCategories.length === 0 && (
            <Text
              style={[
                styles.emptyText,
                {
                  color:
                    colors.secondaryText,
                },
              ]}
            >
              No categories found.
            </Text>
          )}
        </ScrollView>
      </>
    );
  };

  return (
    <Menu
      onOpen={handleOpen}
      renderer={Popover}
      rendererProps={{
        placement: "bottom",
        anchorStyle: {
          backgroundColor:
            colors.elevated,
        },
      }}
    >
      <MenuTrigger>
        <View
          style={[
            styles.trigger,
            hasFilters && {
              backgroundColor:
                colors.selectedBackground,
            },
          ]}
        >
          <Ionicons
            name="filter-outline"
            size={23}
            color={
              hasFilters
                ? colors.accent
                : colors.text
            }
          />

          {hasFilters && (
            <View
              style={[
                styles.indicator,
                {
                  backgroundColor:
                    colors.accent,
                  borderColor:
                    colors.background,
                },
              ]}
            />
          )}
        </View>
      </MenuTrigger>

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: Math.min(
              320,
              width - 24
            ),
            borderRadius: 14,
            paddingVertical: 6,
            backgroundColor:
              colors.elevated,
          },
        }}
      >
        <View style={styles.header}>
          {activeGroup && (
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backButton}
              accessibilityLabel="Back to filters"
            >
              <Ionicons
                name="chevron-back"
                size={23}
                color={colors.accent}
              />
            </TouchableOpacity>
          )}

          <Text
            numberOfLines={1}
            style={[
              styles.heading,
              { color: colors.text },
            ]}
          >
            {activeGroup?.label ??
              "Filter Library"}
          </Text>

          {!activeGroup && hasFilters && (
            <TouchableOpacity
              onPress={() =>
                onChange(
                  createEmptyLibraryFilters()
                )
              }
            >
              <Text
                style={[
                  styles.resetLabel,
                  {
                    color: colors.accent,
                  },
                ]}
              >
                Reset
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View
          style={[
            styles.separator,
            {
              backgroundColor:
                colors.separator,
            },
          ]}
        />

        {activeGroup
          ? renderCategoryList()
          : renderGroupList()}

        <View
          style={[
            styles.separator,
            {
              backgroundColor:
                colors.separator,
            },
          ]}
        />

        <Text
          style={[
            styles.footer,
            {
              color: colors.secondaryText,
            },
          ]}
        >
          {activeCount === 0
            ? "No filters applied"
            : `${activeCount} active ${
                activeCount === 1
                  ? "filter"
                  : "filters"
              }`}
        </Text>
      </MenuOptions>
    </Menu>
  );
};

const styles = StyleSheet.create({
  trigger: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  indicator: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },

  header: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 8,
  },

  heading: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
  },

  backButton: {
    width: 28,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },

  resetLabel: {
    fontSize: 14,
    fontWeight: "500",
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginVertical: 4,
  },

  groupRow: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },

  groupContent: {
    flex: 1,
    minWidth: 0,
  },

  groupLabel: {
    fontSize: 15,
    fontWeight: "500",
  },

  groupSubtitle: {
    fontSize: 12,
    marginTop: 3,
  },

  selectionCount: {
    fontSize: 13,
  },

  searchField: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 12,
    marginVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    height: 38,
    gap: 8,
  },

  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },

  categoryRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    gap: 10,
  },

  categoryContent: {
    flex: 1,
  },

  categoryLabel: {
    flexShrink: 1,
    fontSize: 15,
  },

  categoryCount: {
    fontSize: 12,
    marginTop: 3,
  },

  emptyText: {
    fontSize: 14,
    textAlign: "center",
    padding: 20,
  },

  footer: {
    fontSize: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
});

export default LibraryFilterMenu;
