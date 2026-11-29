
import React, {
  useRef,
  useState,
} from "react";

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
  LibraryBrowseSelection,
  LibraryCategoryType,
} from "../../utils/library/types";

import {
  LIBRARY_CATEGORY_LABELS,
} from "../../utils/library/types";

import type {
  LibraryCategoryGroups,
} from "../../utils/library/categories";

const { Popover } = renderers;

type IconName =
  React.ComponentProps<typeof Ionicons>["name"];

export const BROWSE_GROUPS: {
  type: LibraryCategoryType;
  icon: IconName;
}[] = [
  {
    type: "creator",
    icon: "people-outline",
  },
  {
    type: "genre",
    icon: "musical-notes-outline",
  },
  {
    type: "documentType",
    icon: "documents-outline",
  },
  {
    type: "label",
    icon: "pricetags-outline",
  },
  {
    type: "setlist",
    icon: "list-outline",
  },
];

interface LibraryBrowseMenuProps {
  categories: LibraryCategoryGroups;

  value: LibraryBrowseSelection | null;

  onChange: (
    selection: LibraryBrowseSelection | null
  ) => void;

  sidebarAvailable?: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

const LibraryBrowseMenu = ({
  categories,
  value,
  onChange,
  sidebarAvailable = false,
  sidebarOpen = false,
  onToggleSidebar,
}: LibraryBrowseMenuProps) => {
  const { colors } = useAppTheme();

  const { width, height } =
    useWindowDimensions();

  const menuRef = useRef<Menu>(null);

  const [activeGroup, setActiveGroup] =
    useState<LibraryCategoryType | null>(
      null
    );

  const [searchQuery, setSearchQuery] =
    useState("");

  const handleOpen = () => {
    setActiveGroup(value?.type ?? null);
    setSearchQuery("");
  };

  const handleBack = () => {
    setActiveGroup(null);
    setSearchQuery("");
  };

  const handleSelect = (
    selection: LibraryBrowseSelection | null
  ) => {
    onChange(selection);
    menuRef.current?.close();
  };

  const selectedCategory = value
    ? categories[value.type].find(
        category =>
          category.value === value.value
      )
    : undefined;

  const visibleCategories =
    activeGroup
      ? categories[activeGroup].filter(
          category =>
            category.label
              .toLowerCase()
              .includes(
                searchQuery
                  .trim()
                  .toLowerCase()
              )
        )
      : [];

  const renderGroups = () => (
    <>
      <TouchableOpacity
        style={styles.groupRow}
        onPress={() => handleSelect(null)}
      >
        <Ionicons
          name="library-outline"
          size={22}
          color={
            value === null
              ? colors.accent
              : colors.secondaryText
          }
        />

        <Text
          style={[
            styles.groupLabel,
            {
              flex: 1,
              color:
                value === null
                  ? colors.accent
                  : colors.text,
            },
          ]}
        >
          All Scores
        </Text>

        {value === null && (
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

      {BROWSE_GROUPS.map(group => {
        const selected =
          value?.type === group.type;

        return (
          <TouchableOpacity
            key={group.type}
            activeOpacity={0.65}
            onPress={() => {
              setActiveGroup(group.type);
              setSearchQuery("");
            }}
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
                    color: selected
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

              {selected && selectedCategory && (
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
                  {selectedCategory.label}
                </Text>
              )}
            </View>

            <Text
              style={[
                styles.count,
                {
                  color:
                    colors.tertiaryText,
                },
              ]}
            >
              {categories[group.type].length}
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

  const renderCategories = () => {
    if (!activeGroup) return null;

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
            selectionColor={colors.accent}
            cursorColor={colors.accent}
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
          onPress={() => handleSelect(null)}
          style={styles.categoryRow}
        >
          <Text
            style={[
              styles.categoryLabel,
              { color: colors.accent },
            ]}
          >
            All Scores
          </Text>

          {value === null && (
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
              360,
              height * 0.4
            ),
          }}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
        >
          {visibleCategories.map(category => {
            const selected =
              value?.type === activeGroup &&
              value.value === category.value;

            return (
              <TouchableOpacity
                key={category.value}
                activeOpacity={0.65}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: selected,
                }}
                onPress={() =>
                  handleSelect({
                    type: category.type,
                    value: category.value,
                  })
                }
                style={styles.categoryRow}
              >
                <View style={styles.groupContent}>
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
                      styles.groupSubtitle,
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
      ref={menuRef}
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
            (value !== null ||
              sidebarOpen) && {
              backgroundColor:
                colors.selectedBackground,
            },
          ]}
        >
          <Ionicons
            name="albums-outline"
            size={23}
            color={
              value !== null || sidebarOpen
                ? colors.accent
                : colors.text
            }
          />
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
              accessibilityLabel="Back to browse categories"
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
            {activeGroup
              ? LIBRARY_CATEGORY_LABELS[
                  activeGroup
                ]
              : "Browse Library"}
          </Text>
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
          ? renderCategories()
          : renderGroups()}

        {!activeGroup &&
          sidebarAvailable &&
          onToggleSidebar && (
            <>
              <View
                style={[
                  styles.separator,
                  {
                    backgroundColor:
                      colors.separator,
                  },
                ]}
              />

              <TouchableOpacity
                style={styles.groupRow}
                onPress={() => {
                  menuRef.current?.close();
                  onToggleSidebar();
                }}
              >
                <Ionicons
                  name="grid-outline"
                  size={21}
                  color={colors.secondaryText}
                />

                <Text
                  style={[
                    styles.groupLabel,
                    {
                      flex: 1,
                      color: colors.text,
                    },
                  ]}
                >
                  {sidebarOpen
                    ? "Hide sidebar"
                    : "Show sidebar"}
                </Text>
              </TouchableOpacity>
            </>
          )}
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

  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginVertical: 4,
  },

  groupRow: {
    minHeight: 48,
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

  count: {
    fontSize: 12,
  },

  searchField: {
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    marginHorizontal: 12,
    marginVertical: 8,
    paddingHorizontal: 10,
    gap: 8,
  },

  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },

  categoryRow: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },

  categoryLabel: {
    flexShrink: 1,
    fontSize: 15,
  },

  emptyText: {
    padding: 20,
    fontSize: 14,
    textAlign: "center",
  },
});

export default LibraryBrowseMenu;
