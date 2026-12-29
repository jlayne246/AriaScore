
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

import SetlistContextMenu from "./SetlistContextMenu";

interface Props {
  title: string;

  onBack: () => void;
  onAddScores: () => void;
  onEdit: () => void;
  onEditNotes: () => void;
  onSettings: () => void;
  onDelete: () => void;
  onExport?: () => void;
  onAddToPractice?: () => void;
  onCreateEvent?: () => void;
}

export default function SetlistDetailHeader({
  title,

  onBack,
  onAddScores,
  onEdit,
  onEditNotes,
  onSettings,
  onDelete,
  onExport,
  onAddToPractice,
  onCreateEvent,
}: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          backgroundColor: colors.background,
          borderBottomColor: colors.separator,
        },
      ]}
    >
      <View style={styles.toolbar}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.action}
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
            {
              color: colors.text,
            },
          ]}
        >
          {title}
        </Text>

        <SetlistContextMenu
          accessibilityLabel="Setlist options"
          actions={[
            {
              id: "add",
              label: "Add Scores",
              icon: "add-outline",
              onPress: onAddScores,
            },
            ...(onCreateEvent?[{id:"event",label:"Create Event",icon:"calendar-outline" as const,afterClose:true,onPress:onCreateEvent}]:[]),
            ...(onAddToPractice?[{id:"practice",label:"Add to Practice",icon:"musical-notes-outline" as const,afterClose:true,onPress:onAddToPractice}]:[]),
            {
              id: "edit",
              label: "Edit Setlist",
              icon: "create-outline",
              onPress: onEdit,
            },
            {
              id: "notes",
              label: "Performance Notes",
              icon: "document-text-outline",
              onPress: onEditNotes,
            },
            {
              id: "export",
              label: "Export Setlist",
              icon: "share-outline",
              separatorBefore: true,
              disabled: !onExport,
              afterClose: true,
              onPress: () => onExport?.(),
            },
            {
              id: "settings",
              label: "Setlist Settings",
              icon: "settings-outline",
              onPress: onSettings,
            },
            {
              id: "delete",
              label: "Delete Setlist",
              icon: "trash-outline",
              destructive: true,
              separatorBefore: true,
              onPress: onDelete,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth:
      StyleSheet.hairlineWidth,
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

  action: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
});
