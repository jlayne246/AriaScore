import React, { useRef } from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistWithFolders,
} from "../../utils/setlists/types";

import SetlistContextMenu, {
  type SetlistMenuAction,
} from "./SetlistContextMenu";

interface Props {
  item: SetlistWithFolders;

  onOpen: () => void;
  onAddToPractice?: () => void;
  onCreateEvent?: () => void;
  onEdit: () => void;
  onSettings: () => void;
  onOrganise: () => void;
  onDuplicate: () => void;
  onDelete: () => void;

  onRemoveFromFolder?: () => void;

  selectionMode?: boolean;
    selected?: boolean;

    onLongPress?: () => void;
    onToggleSelection?: () => void;

  subtitle?: string;
  cloudStatus?:string;
  cloudActions?:SetlistMenuAction[];
}

function formatRelativeDate(
  value?: string | null
): string | null {
  if (!value) return null;

  // SQLite timestamps without an explicit
  // timezone represent UTC in this database.
  const normalised =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
      ? value.replace(" ", "T") + "Z"
      : value;

  const date = new Date(normalised);

  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  const diffMs = Math.max(
    0,
    Date.now() - date.getTime()
  );

  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear()
      ? { year: "numeric" }
      : {}),
  });
}

function StatChip({
  label,
}: {
  label: string;
}) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.statChip,
        {
          backgroundColor:
            colors.surfaceSecondary,
        },
      ]}
    >
      <Text
        style={[
          styles.statLabel,
          {
            color: colors.secondaryText,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

function DateMeta({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.dateMeta}>
      <Ionicons
        name={icon}
        size={13}
        color={colors.tertiaryText}
      />

      <Text
        style={[
          styles.dateLabel,
          {
            color: colors.secondaryText,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

function SetlistCard({
  item,

  onOpen,
  onAddToPractice,
  onCreateEvent,
  onEdit,
  onSettings,
  onOrganise,
  onDuplicate,
  onDelete,

  selectionMode = false,
    selected = false,

    onLongPress,
    onToggleSelection,

  onRemoveFromFolder,
  subtitle, cloudStatus, cloudActions,
}: Props) {
  const { colors } = useAppTheme();

  const longPressTriggered = useRef(false);

    const handlePress = () => {
    if (longPressTriggered.current) {
        longPressTriggered.current = false;
        return;
    }

    if (selectionMode) {
        onToggleSelection?.();
    } else {
        onOpen();
    }
    };

    const handleLongPress = () => {
    if (selectionMode) return;

    longPressTriggered.current = true;

    onLongPress?.();
    };

  const description = item.description?.trim();

  const opened = formatRelativeDate(
    item.last_opened_at
  );

  const updated = formatRelativeDate(
    item.updated_at
  );

  const actions: SetlistMenuAction[] = [
    {
      id: "open",
      label: "Open",
      icon: "open-outline",
      onPress: onOpen,
    },
    {
      id: "edit",
      label: "Edit",
      icon: "create-outline",
      onPress: onEdit,
    },
    {
      id: "settings",
      label: "Settings",
      icon: "settings-outline",
      onPress: onSettings,
    },
    {
      id: "organise",
      label: "Organise into Folders",
      icon: "folder-outline",
      separatorBefore: true,
      onPress: onOrganise,
    },
    {
      id: "duplicate",
      label: "Duplicate",
      icon: "copy-outline",
      onPress: onDuplicate,
    },
  ];

  if(onAddToPractice)actions.splice(1,0,{id:"practice",label:"Add to Practice",icon:"musical-notes-outline",afterClose:true,onPress:onAddToPractice});
  if(onCreateEvent)actions.splice(1,0,{id:"event",label:"Create Event",icon:"calendar-outline",afterClose:true,onPress:onCreateEvent});
  if(cloudActions?.length)actions.push(...cloudActions);
  if (onRemoveFromFolder) {
    actions.push({
      id: "remove",
      label: "Remove from Folder",
      icon: "remove-circle-outline",
      separatorBefore: true,
      onPress: onRemoveFromFolder,
    });
  }

  actions.push({
    id: "delete",
    label: "Delete Setlist",
    icon: "trash-outline",
    destructive: true,
    separatorBefore: !onRemoveFromFolder,
    onPress: onDelete,
  });

  return (
    <View
      style={[
        styles.card,
        {
            backgroundColor: selected
                ? colors.selectedBackground
                : colors.surface,

            borderColor: selected
                ? colors.accent
                : colors.border,
        }
      ]}
    >
      <TouchableOpacity
        style={styles.content}
        activeOpacity={0.75}

        onPressIn={() => {
            longPressTriggered.current = false;
        }}

        onPress={handlePress}

        onLongPress={handleLongPress}

        delayLongPress={350}

        accessibilityRole={
            selectionMode
            ? "checkbox"
            : "button"
        }

        accessibilityState={
            selectionMode
            ? { checked: selected }
            : undefined
        }

        accessibilityLabel={
            `${item.name}, ${item.item_count} scores`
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
            name="list-outline"
            size={28}
            color={colors.accent}
          />
        </View>

        <View style={styles.details}>
          <Text
            numberOfLines={2}
            style={[
              styles.title,
              { color: colors.text },
            ]}
          >
            {item.name}
          </Text>

          {!!description && (
            <Text
              numberOfLines={2}
              style={[
                styles.description,
                {
                  color: colors.secondaryText,
                },
              ]}
            >
              {description}
            </Text>
          )}

          {!!subtitle && (
            <Text
              numberOfLines={1}
              style={[
                styles.subtitle,
                {
                  color: colors.tertiaryText,
                },
              ]}
            >
              {subtitle}
            </Text>
          )}

          {cloudStatus&&<DateMeta icon="cloud-outline" label={cloudStatus}/>}
          <View style={styles.stats}>
            <StatChip
              label={
                item.item_count === 0
                  ? "No scores yet"
                  : `${item.item_count} ${
                      item.item_count === 1
                        ? "score"
                        : "scores"
                    }`
              }
            />

            {item.item_count > 0 && (
              <StatChip
                label={`${item.total_pages} ${
                  item.total_pages === 1
                    ? "page"
                    : "pages"
                }`}
              />
            )}
          </View>

          <View style={styles.dateRow}>
            <DateMeta
              icon="time-outline"
              label={
                opened
                  ? `Opened ${opened}`
                  : "Never opened"
              }
            />

            {updated && (
              <DateMeta
                icon="create-outline"
                label={`Updated ${updated}`}
              />
            )}
          </View>
        </View>
      </TouchableOpacity>

      {selectionMode ? (
        <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityLabel={`Select ${item.name}`}
            accessibilityState={{
            checked: selected,
            }}
            onPress={onToggleSelection}
            style={{
            width: 40,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            }}
        >
            <Ionicons
            name={
                selected
                ? "checkmark-circle"
                : "ellipse-outline"
            }
            size={26}
            color={
                selected
                ? colors.accent
                : colors.secondaryText
            }
            />
        </TouchableOpacity>
        ) : (
        <SetlistContextMenu
            actions={actions}
            accessibilityLabel={
            `Options for ${item.name}`
            }
        />
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
    paddingRight: 4,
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
    height: 66,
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

  description: {
    fontSize: 14,
  },

  subtitle: {
    fontSize: 12,
  },

  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },

  statChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },

  statLabel: {
    fontSize: 12,
    fontWeight: "500",
  },

  dateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
    marginTop: 4,
  },

  dateMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  dateLabel: {
    fontSize: 12,
  },
});

export default React.memo(SetlistCard);
