
import React, { useState } from "react";

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistEntryWithMusic,
} from "../../types";

import MusicItemCard from "../MusicItemCard";

interface Props {
  entry: SetlistEntryWithMusic;

  index: number;
  isActive?: boolean;

  onDrag: () => void;
  dragDisabled?: boolean;
  onSection?: () => void;
  onOpen: () => void;
  onEditNotes: () => void;
  onRemove: () => void;
}

export default function SetlistEntryCard({
  entry,
  index,

  isActive = false,

  onDrag,
  dragDisabled = false,
  onSection,
  onOpen,
  onEditNotes,
  onRemove,
}: Props) {
  const { colors } = useAppTheme();

  const [notesExpanded, setNotesExpanded] =
    useState(false);

  const music = entry.music;

  const sourceTitle =
    music.metadata?.title?.trim() ||
    music.title?.trim() ||
    "Untitled Score";

  const customTitle =
    entry.entry_title?.trim();

  const displayTitle =
    customTitle || sourceTitle;

  const isExcerpt =
    entry.start_page != null &&
    entry.end_page != null;

  const pageLabel = isExcerpt
    ? entry.start_page === entry.end_page
      ? `Page ${entry.start_page}`
      : `Pages ${entry.start_page}–${entry.end_page}`
    : "Full score";

  const excerptPageCount = isExcerpt
    ? entry.end_page! -
      entry.start_page! + 1
    : undefined;

  const subtitle = isExcerpt
    ? customTitle
      ? `${sourceTitle} · ${pageLabel}`
      : pageLabel
    : customTitle
      ? `${sourceTitle} · Full score`
      : undefined;

  const hasNotes =
    !!entry.notes?.trim();

  return (
    <View
      style={[
        styles.container,
        {
          opacity: isActive ? 0.85 : 1,
        },
      ]}
    >
      <TouchableOpacity
        disabled={dragDisabled}
        onLongPress={() => { if (!isActive) onDrag(); }}
        delayLongPress={180}
        activeOpacity={1}
        accessibilityRole="button"
        accessibilityLabel={
          `Reorder entry ${index + 1}`
        }
        style={styles.dragHandle}
      >
        <Text
          style={[
            styles.position,
            {
              color: colors.secondaryText,
            },
          ]}
        >
          {index + 1}
        </Text>

        {!dragDisabled && <Ionicons
          name="reorder-two-outline"
          size={23}
          color={colors.tertiaryText}
        />}
      </TouchableOpacity>

      <View style={styles.content} pointerEvents={isActive ? "none" : "auto"}>
        <MusicItemCard
          item={music}
          displayTitle={
            customTitle || undefined
          }
          displaySubtitle={subtitle}
          displayPageCount={excerptPageCount}

          onOpen={onOpen}
          onDelete={onRemove}

          deleteTitle={
            `Remove "${displayTitle}"?`
          }

          deleteMessage={
            "This removes the entry from " +
            "this setlist only. The score " +
            "remains in your library."
          }

          deleteConfirmLabel="Remove"

          onShare={() => {}}
        />

        <View
          style={[
            styles.notesContainer,
            {
              backgroundColor:
                colors.surfaceSecondary,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => {
              if (hasNotes) {
                setNotesExpanded(
                  previous => !previous
                );
              } else {
                onEditNotes();
              }
            }}
            accessibilityRole="button"
            accessibilityState={
              hasNotes
                ? { expanded: notesExpanded }
                : undefined
            }
            style={styles.notesPreview}
          >
            <Ionicons
              name="document-text-outline"
              size={17}
              color={
                hasNotes
                  ? colors.accent
                  : colors.tertiaryText
              }
            />

            <Text
              numberOfLines={
                notesExpanded ? undefined : 2
              }
              style={[
                styles.notesText,
                {
                  color: colors.secondaryText,
                },
              ]}
            >
              {hasNotes
                ? entry.notes
                : "Add entry notes"}
            </Text>

            {onSection && <TouchableOpacity onPress={onSection} accessibilityRole="button"
            accessibilityLabel={`Change section for ${displayTitle}`} style={[styles.editButton, { flexDirection: "row", gap: 4, paddingHorizontal: 6 }]}>
            <Ionicons name="albums-outline" size={17} color={colors.accent} />
            <Text style={{ color: colors.accent, fontSize: 12 }}>Section</Text>
          </TouchableOpacity>}

          {hasNotes && (
              <Ionicons
                name={
                  notesExpanded
                    ? "chevron-up"
                    : "chevron-down"
                }
                size={15}
                color={colors.secondaryText}
              />
            )}
          </TouchableOpacity>

          {hasNotes && (
            <TouchableOpacity
              onPress={onEditNotes}
              accessibilityRole="button"
              accessibilityLabel={
                `Edit notes for ${displayTitle}`
              }
              style={styles.editButton}
            >
              <Ionicons
                name="create-outline"
                size={18}
                color={colors.accent}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 6,
  },

  dragHandle: {
    width: 44,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },

  position: {
    fontSize: 13,
    fontWeight: "600",
  },

  content: {
    flex: 1,
  },

  notesContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },

  notesPreview: {
    flex: 1,
    minHeight: 38,
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 10,
    gap: 8,
  },

  notesText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },

  editButton: {
    width: 36,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
  },
});
