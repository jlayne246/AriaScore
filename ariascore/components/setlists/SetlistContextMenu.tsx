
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

import { useAppTheme } from "../../utils/theme/useAppTheme";

const { Popover } = renderers;

export interface SetlistMenuAction {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;

  onPress: () => void;

  destructive?: boolean;
  separatorBefore?: boolean;
  disabled?: boolean;
}

interface Props {
  actions: SetlistMenuAction[];
  accessibilityLabel?: string;
}

export default function SetlistContextMenu({
  actions,
  accessibilityLabel = "More options",
}: Props) {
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
            accessibilityLabel,
          },
        }}
      >
        <View style={styles.trigger}>
          <Ionicons
            name="ellipsis-vertical"
            size={22}
            color={colors.secondaryText}
          />
        </View>
      </MenuTrigger>

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: 260,
            borderRadius: 14,
            paddingVertical: 6,
            backgroundColor: colors.elevated,
          },
        }}
      >
        {actions.map(action => {
          const color = action.disabled
            ? colors.disabledText
            : action.destructive
              ? colors.danger
              : colors.text;

          return (
            <React.Fragment key={action.id}>
              {action.separatorBefore && (
                <View
                  style={[
                    styles.separator,
                    {
                      backgroundColor:
                        colors.separator,
                    },
                  ]}
                />
              )}

              <MenuOption
                onSelect={action.onPress}
                disabled={action.disabled}
              >
                <View style={styles.menuRow}>
                  <Ionicons
                    name={action.icon}
                    size={21}
                    color={color}
                    style={styles.icon}
                  />

                  <Text
                    style={[
                      styles.label,
                      { color },
                    ]}
                  >
                    {action.label}
                  </Text>
                </View>
              </MenuOption>
            </React.Fragment>
          );
        })}
      </MenuOptions>
    </Menu>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  menuRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
  },

  icon: {
    width: 24,
  },

  label: {
    flex: 1,
    fontSize: 15,
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginVertical: 4,
  },
});
