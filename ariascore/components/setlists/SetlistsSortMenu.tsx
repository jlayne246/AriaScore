
import React from "react";

import {
  View,
  Text,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  Menu,
  MenuTrigger,
  MenuOptions,
  MenuOption,
  renderers,
} from "react-native-popup-menu";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  SetlistSortMode,
} from "../../utils/setlists/types";

const { Popover } = renderers;

interface SetlistsSortMenuProps {
  value: SetlistSortMode;

  onChange: (
    value: SetlistSortMode
  ) => void;
}

const SORT_OPTIONS: {
  value: SetlistSortMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    value: "name",
    label: "Name",
    icon: "text-outline",
  },
  {
    value: "opened",
    label: "Recently Opened",
    icon: "time-outline",
  },
  {
    value: "updated",
    label: "Recently Updated",
    icon: "create-outline",
  },
  {
    value: "scores",
    label: "Most Scores",
    icon: "layers-outline",
  },
];

export default function SetlistsSortMenu({
  value,
  onChange,
}: SetlistsSortMenuProps) {

  const { colors } = useAppTheme();

  return (
    <Menu
      renderer={Popover}
      rendererProps={{
        placement: "bottom",
        anchorStyle: {
          backgroundColor: colors.elevated,
        },
      }}
    >
      <MenuTrigger
        customStyles={{
          triggerTouchable: {
            accessibilityRole: "button",
            accessibilityLabel: "Sort setlists",
          },
        }}
      >
        <View style={styles.trigger}>
          <Ionicons
            name="swap-vertical-outline"
            size={23}
            color={colors.text}
          />
        </View>
      </MenuTrigger>

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: 270,
            borderRadius: 14,
            paddingVertical: 6,
            backgroundColor: colors.elevated,
          },
        }}
      >
        <Text
          style={[
            styles.heading,
            {
              color: colors.text,
            },
          ]}
        >
          Sort Setlists
        </Text>

        <View
          style={[
            styles.separator,
            {
              backgroundColor:
                colors.separator,
            },
          ]}
        />

        {SORT_OPTIONS.map(option => {

          const selected =
            option.value === value;

          return (
            <MenuOption
              key={option.value}
              onSelect={() =>
                onChange(option.value)
              }
            >
              <View style={styles.menuRow}>
                <Ionicons
                  name={option.icon}
                  size={21}
                  color={
                    selected
                      ? colors.accent
                      : colors.secondaryText
                  }
                />

                <Text
                  style={[
                    styles.menuLabel,
                    {
                      color: selected
                        ? colors.accent
                        : colors.text,
                    },
                  ]}
                >
                  {option.label}
                </Text>

                {selected && (
                  <Ionicons
                    name="checkmark"
                    size={21}
                    color={colors.accent}
                  />
                )}
              </View>
            </MenuOption>
          );
        })}
      </MenuOptions>
    </Menu>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  heading: {
    fontSize: 17,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
    marginHorizontal: 12,
  },

  menuRow: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  menuLabel: {
    flex: 1,
    fontSize: 15,
  },
});
