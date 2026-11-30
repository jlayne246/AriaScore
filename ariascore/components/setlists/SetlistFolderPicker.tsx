
import React, {
  useMemo,
  useState,
} from "react";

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

import {
  sortSetlistFolders,
} from "../../utils/setlists/sorting";

type BaseProps = {
  folders: SetlistFolderSummary[];
  excludedIds?: number[];
  allowRoot?: boolean;
};

type Props = BaseProps & (
  | {
      mode: "single";
      selectedId: number | null;

      onChange: (
        id: number | null
      ) => void;
    }
  | {
      mode: "multiple";
      selectedIds: number[];

      onChange: (
        ids: number[]
      ) => void;
    }
);

export default function SetlistFolderPicker(
  props: Props
) {
  const { colors } = useAppTheme();

  const {
    folders,
    excludedIds = [],
    allowRoot = true,
  } = props;

  const [expanded, setExpanded] = useState<
    Set<number>
  >(() => {
    const result = new Set<number>();

    const initialIds =
      props.mode === "multiple"
        ? props.selectedIds
        : props.selectedId === null
          ? []
          : [props.selectedId];

    const map = new Map(
      folders.map(folder => [
        folder.id,
        folder,
      ])
    );

    for (const id of initialIds) {
      const visited = new Set<number>();

      let currentId: number | null = id;

      while (currentId !== null) {
        if (visited.has(currentId)) break;

        visited.add(currentId);

        const folder = map.get(currentId);

        if (!folder) break;

        if (folder.parent_id !== null) {
          result.add(folder.parent_id);
        }

        currentId = folder.parent_id;
      }
    }

    return result;
  });

  const childrenMap = useMemo(() => {
    const map = new Map<
      number | null,
      SetlistFolderSummary[]
    >();

    const excluded = new Set(excludedIds);

    for (const folder of sortSetlistFolders(folders)) {
      if (excluded.has(folder.id)) continue;

      const siblings =
        map.get(folder.parent_id) ?? [];

      siblings.push(folder);

      map.set(folder.parent_id, siblings);
    }

    return map;
  }, [folders, excludedIds]);

  const rows = useMemo(() => {
    const result: {
      folder: SetlistFolderSummary;
      depth: number;
    }[] = [];

    const visited = new Set<number>();

    const walk = (
      parentId: number | null,
      depth: number
    ) => {
      const children =
        childrenMap.get(parentId) ?? [];

      for (const folder of children) {
        if (visited.has(folder.id)) continue;

        visited.add(folder.id);

        result.push({
          folder,
          depth,
        });

        if (expanded.has(folder.id)) {
          walk(folder.id, depth + 1);
        }
      }
    };

    walk(null, 0);

    return result;
  }, [childrenMap, expanded]);

  const toggleExpanded = (id: number) => {
    setExpanded(previous => {
      const next = new Set(previous);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  };

  const isSelected = (id: number) =>
    props.mode === "single"
      ? props.selectedId === id
      : props.selectedIds.includes(id);

  const selectFolder = (id: number) => {
    if (props.mode === "single") {
      props.onChange(id);
      return;
    }

    props.onChange(
      props.selectedIds.includes(id)
        ? props.selectedIds.filter(
            selected => selected !== id
          )
        : [...props.selectedIds, id]
    );
  };

  return (
    <View style={styles.container}>
      {props.mode === "single" && allowRoot && (
        <TouchableOpacity
          accessibilityRole="radio"
          accessibilityState={{
            checked: props.selectedId === null,
          }}
          onPress={() => props.onChange(null)}
          style={[
            styles.row,
            {
              backgroundColor:
                props.selectedId === null
                  ? colors.selectedBackground
                  : colors.surface,
            },
          ]}
        >
          <Ionicons
            name="home-outline"
            size={23}
            color={colors.accent}
          />

          <Text
            style={[
              styles.label,
              { color: colors.text },
            ]}
          >
            Setlists (Root)
          </Text>

          <Ionicons
            name={
              props.selectedId === null
                ? "radio-button-on"
                : "radio-button-off"
            }
            size={23}
            color={colors.accent}
          />
        </TouchableOpacity>
      )}

      {rows.map(({ folder, depth }) => {
        const hasChildren =
          (childrenMap.get(folder.id)?.length ?? 0) > 0;

        const open = expanded.has(folder.id);

        const selected = isSelected(folder.id);

        return (
          <View
            key={folder.id}
            style={[
              styles.row,
              {
                paddingLeft:
                  8 + Math.min(depth, 5) * 14,

                backgroundColor: selected
                  ? colors.selectedBackground
                  : colors.surface,
              },
            ]}
          >
            {hasChildren ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={
                  `${open ? "Collapse" : "Expand"} ${folder.name}`
                }
                accessibilityState={{
                  expanded: open,
                }}
                onPress={() =>
                  toggleExpanded(folder.id)
                }
                style={styles.expandButton}
              >
                <Ionicons
                  name={
                    open
                      ? "chevron-down"
                      : "chevron-forward"
                  }
                  size={17}
                  color={colors.secondaryText}
                />
              </TouchableOpacity>
            ) : (
              <View style={styles.expandButton} />
            )}

            <TouchableOpacity
              accessibilityRole={
                props.mode === "single"
                  ? "radio"
                  : "checkbox"
              }
              accessibilityState={{
                checked: selected,
              }}
              activeOpacity={0.7}
              onPress={() =>
                selectFolder(folder.id)
              }
              style={styles.selection}
            >
              <Ionicons
                name={
                  open
                    ? "folder-open-outline"
                    : "folder-outline"
                }
                size={23}
                color={colors.accent}
              />

              <Text
                numberOfLines={2}
                style={[
                  styles.label,
                  { color: colors.text },
                ]}
              >
                {folder.name}
              </Text>

              <Ionicons
                name={
                  props.mode === "single"
                    ? selected
                      ? "radio-button-on"
                      : "radio-button-off"
                    : selected
                      ? "checkbox"
                      : "square-outline"
                }
                size={23}
                color={
                  selected
                    ? colors.accent
                    : colors.secondaryText
                }
              />
            </TouchableOpacity>
          </View>
        );
      })}

      {rows.length === 0 &&
        props.mode === "multiple" && (
          <Text
            style={{
              color: colors.secondaryText,
              textAlign: "center",
              padding: 20,
            }}
          >
            No folders available. Create a folder first.
          </Text>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },

  row: {
    minHeight: 48,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 6,
  },

  expandButton: {
    width: 28,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  selection: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },

  label: {
    flex: 1,
    fontSize: 15,
  },
});
