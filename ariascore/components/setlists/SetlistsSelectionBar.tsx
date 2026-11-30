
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

import { useAppTheme } from "../../utils/theme/useAppTheme";

export type SetlistBulkAction =
  | "add"
  | "move"
  | "duplicate"
  | "remove"
  | "delete";

interface HeaderProps {
  selectedCount: number;
  totalCount: number;

  onCancel: () => void;
  onSelectAll: () => void;
}

export function SetlistsSelectionHeader({
  selectedCount,
  totalCount,
  onCancel,
  onSelectAll,
}: HeaderProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  const allSelected =
    totalCount > 0 &&
    selectedCount === totalCount;

  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: colors.background,
        borderBottomWidth:
          StyleSheet.hairlineWidth,
        borderBottomColor: colors.separator,
      }}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onCancel}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel="Exit selection mode"
        >
          <Ionicons
            name="close"
            size={26}
            color={colors.accent}
          />
        </TouchableOpacity>

        <Text
          style={[
            styles.title,
            { color: colors.text },
          ]}
        >
          {selectedCount} selected
        </Text>

        <TouchableOpacity
          onPress={onSelectAll}
          disabled={totalCount === 0}
          accessibilityRole="button"
          accessibilityLabel={
            allSelected
              ? "Deselect all"
              : "Select all"
          }
          style={styles.headerButton}
        >
          <Ionicons
            name={
              allSelected
                ? "checkbox"
                : "square-outline"
            }
            size={24}
            color={colors.accent}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface BarProps {
  selectedCount: number;

  allowMove: boolean;
  allowRemove: boolean;

  onAction: (
    action: SetlistBulkAction
  ) => void;
}

export default function SetlistsSelectionBar({
  selectedCount,
  allowMove,
  allowRemove,
  onAction,
}: BarProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  const disabled = selectedCount === 0;

  const actions: {
    id: SetlistBulkAction;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    destructive?: boolean;
  }[] = [
    {
      id: "add",
      label: "Add to",
      icon: "folder-outline",
    },
  ];

  if (allowMove) {
    actions.push({
      id: "move",
      label: "Move",
      icon: "arrow-redo-outline",
    });
  }

  actions.push({
    id: "duplicate",
    label: "Duplicate",
    icon: "copy-outline",
  });

  if (allowRemove) {
    actions.push({
      id: "remove",
      label: "Remove",
      icon: "remove-circle-outline",
    });
  }

  actions.push({
    id: "delete",
    label: "Delete",
    icon: "trash-outline",
    destructive: true,
  });

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: insets.bottom + 8,
          backgroundColor: colors.elevated,
          borderTopColor: colors.separator,
        },
      ]}
    >
      {actions.map(action => {
        const color = disabled
          ? colors.disabledText
          : action.destructive
            ? colors.danger
            : colors.accent;

        return (
          <TouchableOpacity
            key={action.id}
            disabled={disabled}
            onPress={() =>
              onAction(action.id)
            }
            accessibilityRole="button"
            accessibilityState={{
              disabled,
            }}
            accessibilityLabel={action.label}
            style={styles.action}
          >
            <Ionicons
              name={action.icon}
              size={23}
              color={color}
            />

            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.label,
                { color },
              ]}
            >
              {action.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
  },

  headerButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  title: {
    flex: 1,
    fontSize: 21,
    fontWeight: "600",
    marginLeft: 4,
  },

  bar: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    paddingHorizontal: 4,
  },

  action: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },

  label: {
    fontSize: 12,
    fontWeight: "500",
  },
});
