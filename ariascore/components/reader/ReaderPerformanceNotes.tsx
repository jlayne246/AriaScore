
import React, {
  useEffect,
  useState,
} from "react";

import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  ReaderContext,
} from "../../types";

import {
  getSetlistNotes,
  getSetlistEntryNotes,
} from "../../utils/setlists/notes";

import { Ionicons } from "@expo/vector-icons";

interface Props {
  context: ReaderContext;
  scoreTitle?: string;
  active: boolean;
  collapsible?: boolean;
}

interface NotesResult {
  setlistId: number;
  entryId?: number;

  setlistNotes: string | null;
  entryNotes: string | null;
}

export default function ReaderPerformanceNotes({
  context,
  scoreTitle,
  active,
  collapsible = false,
}: Props) {
  const { colors } = useAppTheme();

  const activeEntry =
    context.entries[
      context.currentIndex - 1
    ];

  const setlistId = context.setlistId;
  const entryId = activeEntry?.id;

  const entryTitle =
    activeEntry?.entry_title?.trim() ||
    scoreTitle?.trim() ||
    "Current score";

  const [result, setResult] =
    useState<NotesResult | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [retry, setRetry] =
    useState(0);

  const [expandedSections, setExpandedSections] =
    useState<Record<string, boolean>>({
        entry: true,
        setlist: false,
    });

  const toggleSection = (id: string) => {
    setExpandedSections(previous => ({
        ...previous,
        [id]: !previous[id],
    }));
    };

  useEffect(() => {
    if (!active) return;

    let cancelled = false;

    setLoading(true);
    setError(null);

    const loadNotes = async () => {
      try {
        const setlistNotes =
          await getSetlistNotes(
            setlistId
          );

        const entryNotes =
          entryId != null
            ? await getSetlistEntryNotes(
                entryId
              )
            : null;

        if (cancelled) return;

        setResult({
          setlistId,
          entryId,
          setlistNotes,
          entryNotes,
        });
      } catch (error) {
        if (cancelled) return;

        console.error(
          "Could not load performance notes:",
          error
        );

        setError(
          "Unable to load performance notes."
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadNotes();

    return () => {
      cancelled = true;
    };
  }, [
    active,
    setlistId,
    entryId,
    retry,
  ]);

  const matchesCurrentEntry =
    result?.setlistId === setlistId &&
    result?.entryId === entryId;

  if (!active) {
    return null;
  }

  if (loading) {
    return (
      <View style={styles.status}>
        <ActivityIndicator
          color={colors.accent}
        />

        <Text
          style={{
            color: colors.secondaryText,
            fontSize: 13,
          }}
        >
          Loading notes...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.status}>
        <Text
          style={{
            color: colors.secondaryText,
            fontSize: 14,
            textAlign: "center",
          }}
        >
          {error}
        </Text>

        <TouchableOpacity
          accessibilityRole="button"
          onPress={() =>
            setRetry(previous => previous + 1)
          }
        >
          <Text
            style={{
              color: colors.accent,
              fontWeight: "600",
            }}
          >
            Retry
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!matchesCurrentEntry) {
    return (
      <View style={styles.status}>
        <ActivityIndicator
          color={colors.accent}
        />
      </View>
    );
  }

  const sections = [
    {
      id: "entry",
      label: "Current Entry",
      title: entryTitle,
      notes: result?.entryNotes,
      empty: "No notes for this entry.",
    },
    {
      id: "setlist",
      label: "Setlist Notes",
      title: context.setlistName,
      notes: result?.setlistNotes,
      empty: "No general setlist notes.",
    },
  ];

  
return (
  <View style={styles.container}>
    {sections.map((section, index) => {
      const hasNotes =
        !!section.notes?.trim();

      const expanded =
        !collapsible ||
        expandedSections[section.id];

      const heading = (
        <>
          <Ionicons
            name={
              section.id === "entry"
                ? "document-text-outline"
                : "list-outline"
            }
            size={22}
            color={colors.accent}
          />

          <View style={{ flex: 1, gap: 3 }}>
            <Text
              style={[
                styles.title,
                {
                  color: colors.text,
                },
              ]}
            >
              {section.label}
            </Text>

            <Text
              numberOfLines={1}
              style={{
                color: colors.secondaryText,
                fontSize: 13,
              }}
            >
              {section.title}
            </Text>
          </View>

          {collapsible && (
            <Ionicons
              name={
                expanded
                  ? "chevron-up"
                  : "chevron-down"
              }
              size={17}
              color={colors.secondaryText}
            />
          )}
        </>
      );

      return (
        <React.Fragment key={section.id}>
          {index > 0 && (
            <View
              style={[
                styles.divider,
                {
                  backgroundColor:
                    colors.separator,
                },
              ]}
            />
          )}

          <View style={styles.section}>
            {collapsible ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{
                  expanded,
                }}

                onPress={() =>
                  toggleSection(section.id)
                }

                style={styles.sectionHeader}
              >
                {heading}
              </TouchableOpacity>
            ) : (
              <View style={styles.sectionHeader}>
                {heading}
              </View>
            )}

            {expanded && (
              <View
                style={[
                  styles.notesBody,
                  {
                    backgroundColor:
                      colors.surface,
                  },
                ]}
              >
                <Text
                  selectable={hasNotes}
                  style={[
                    styles.notes,
                    {
                      color: hasNotes
                        ? colors.text
                        : colors.tertiaryText,
                    },
                  ]}
                >
                  {hasNotes
                    ? section.notes
                    : section.empty}
                </Text>
              </View>
            )}
          </View>
        </React.Fragment>
      );
    })}
  </View>
);

}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },

  section: {
    gap: 6,
  },

  label: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  title: {
    fontSize: 15,
    fontWeight: "600",
  },

  notes: {
    fontSize: 15,
    lineHeight: 23,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },

  status: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
    gap: 12,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 42,
    gap: 10,
  },

  notesBody: {
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
});
