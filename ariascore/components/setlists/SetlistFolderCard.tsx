
import React from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistFolderSummary,
} from "../../utils/setlists/types";

import SetlistContextMenu from "./SetlistContextMenu";

interface Props {
  folder: SetlistFolderSummary;

  subtitle?: string;
  cloudOnly?:boolean;

  onOpen: () => void;
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
}

function SetlistFolderCard({
  folder,
  subtitle,cloudOnly=false,

  onOpen,
  onRename,
  onMove,
  onDelete,
}: Props) {
  const { colors } = useAppTheme();

  const countParts: string[] = [];

  if (folder.folder_count > 0) {
    countParts.push(
      `${folder.folder_count} ${
        folder.folder_count === 1
          ? "folder"
          : "folders"
      }`
    );
  }

  if (folder.setlist_count > 0) {
    countParts.push(
      `${folder.setlist_count} ${
        folder.setlist_count === 1
          ? "setlist"
          : "setlists"
      }`
    );
  }

  const countLabel =
    countParts.length > 0
      ? countParts.join(" · ")
      : "Empty folder";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <TouchableOpacity
        style={styles.content}
        onPress={onOpen}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={
          `${folder.name}, ${countLabel}`
        }
      >
        <View
          style={[
            styles.iconContainer,
            {
              backgroundColor:
                colors.selectedBackground,
            },
          ]}
        >
          <Ionicons
            name={cloudOnly?"cloud-outline":"folder"}
            size={28}
            color={colors.accent}
          />
        </View>

        <View style={styles.details}>
          <Text
            numberOfLines={1}
            style={[
              styles.title,
              { color: colors.text },
            ]}
          >
            {folder.name}
          </Text>

          {subtitle && (
            <Text
              numberOfLines={1}
              style={[
                styles.subtitle,
                { color: colors.tertiaryText },
              ]}
            >
              {subtitle}
            </Text>
          )}

          <Text
            style={[
              styles.count,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {cloudOnly?"Cloud folder · ":""}{countLabel}
          </Text>
        </View>
      </TouchableOpacity>

      {!cloudOnly&&<SetlistContextMenu
        accessibilityLabel={
          `Options for ${folder.name}`
        }
        actions={[
          {
            id: "open",
            label: "Open",
            icon: "folder-open-outline",
            onPress: onOpen,
          },
          {
            id: "rename",
            label: "Rename",
            icon: "create-outline",
            onPress: onRename,
          },
          {
            id: "move",
            label: "Move Folder",
            icon: "folder-outline",
            onPress: onMove,
          },
          {
            id: "delete",
            label: "Delete Folder",
            icon: "trash-outline",
            destructive: true,
            separatorBefore: true,
            onPress: onDelete,
          },
        ]}
      />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingRight: 4,
    marginBottom: 10,
  },

  content: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 12,
  },

  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  details: {
    flex: 1,
    gap: 4,
  },

  title: {
    fontSize: 17,
    fontWeight: "600",
  },

  subtitle: {
    fontSize: 12,
  },

  count: {
    fontSize: 13,
  },
});

export default React.memo(SetlistFolderCard);
