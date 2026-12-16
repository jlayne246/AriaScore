
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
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

const { Popover } = renderers;

interface SetlistsAddMenuProps {
  onCreateSetlist: () => void;
  onCreateFolder: () => void;

  allowCreateFolder?: boolean;
  onAddExisting?: () => void;
}

export default function SetlistsAddMenu({
  onCreateSetlist,
  onCreateFolder,

  allowCreateFolder = true,
  onAddExisting,
}: SetlistsAddMenuProps) {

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
            accessibilityLabel: "Add",
          },
        }}
      >
        <View style={styles.trigger}>
          <Ionicons
            name="add"
            size={28}
            color={colors.accent}
          />
        </View>
      </MenuTrigger>

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: 230,
            borderRadius: 14,
            paddingVertical: 6,
            backgroundColor: colors.elevated,
          },
        }}
      >
        <MenuOption
          onSelect={onCreateSetlist}
        >
          <View style={styles.menuRow}>
            <Ionicons
              name="list-outline"
              size={22}
              color={colors.accent}
            />

            <Text
              style={[
                styles.menuLabel,
                {
                  color: colors.text,
                },
              ]}
            >
              New Setlist
            </Text>
          </View>
        </MenuOption>

        {onAddExisting && (
          <MenuOption onSelect={onAddExisting}>
            <View style={styles.menuRow}>
              <Ionicons name="list-outline" size={22} color={colors.accent} />
              <Text style={[styles.menuLabel, { color: colors.text }]}>
                Add Existing Setlists
              </Text>
            </View>
          </MenuOption>
        )}

        {allowCreateFolder && (
          <MenuOption
            onSelect={onCreateFolder}
          >
            <View style={styles.menuRow}>
              <Ionicons
                name="folder-outline"
                size={22}
                color={colors.accent}
              />

              <Text
                style={[
                  styles.menuLabel,
                  {
                    color: colors.text,
                  },
                ]}
              >
                New Folder
              </Text>
            </View>
          </MenuOption>
        )}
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

  menuRow: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  menuLabel: {
    flex: 1,
    fontSize: 15,
  },
});
