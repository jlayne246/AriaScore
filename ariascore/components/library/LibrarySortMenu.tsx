
import React from "react";

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  Menu,
  MenuTrigger,
  MenuOptions,
  renderers,
} from "react-native-popup-menu";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  LibrarySortField,
  LibrarySortOptions,
  LibrarySortDirection,
} from "../../utils/library/types";

import {
  LIBRARY_SORT_LABELS,
} from "../../utils/library/types";

const { Popover } = renderers;

interface LibrarySortMenuProps {
  value: LibrarySortOptions;

  onChange: (
    value: LibrarySortOptions
  ) => void;
}

type IconName =
  React.ComponentProps<typeof Ionicons>["name"];

const SORT_FIELDS: {
  field: LibrarySortField;
  icon: IconName;
}[] = [
  {
    field: "title",
    icon: "text-outline",
  },
  {
    field: "creator",
    icon: "people-outline",
  },
  {
    field: "dateAdded",
    icon: "calendar-outline",
  },
  {
    field: "lastOpened",
    icon: "time-outline",
  },
  {
    field: "pageCount",
    icon: "documents-outline",
  },
];

const getDirectionLabel = (
  field: LibrarySortField,
  direction: LibrarySortDirection
): string => {
  switch (field) {
    case "title":
    case "creator":
      return direction === "asc"
        ? "A–Z"
        : "Z–A";

    case "pageCount":
      return direction === "asc"
        ? "Fewest pages first"
        : "Most pages first";

    case "dateAdded":
    case "lastOpened":
      return direction === "asc"
        ? "Oldest first"
        : "Newest first";
  }
};

const getDefaultDirection = (
  field: LibrarySortField
): LibrarySortDirection => {
  return (
    field === "dateAdded" ||
    field === "lastOpened"
  )
    ? "desc"
    : "asc";
};

const LibrarySortMenu = ({
  value,
  onChange,
}: LibrarySortMenuProps) => {
  const { colors } = useAppTheme();

  const handleFieldChange = (
    field: LibrarySortField
  ) => {
    if (field === value.field) return;

    onChange({
      field,
      direction: getDefaultDirection(field),
    });
  };

  const renderRow = (
    label: string,
    icon: IconName,
    selected: boolean,
    onPress: () => void
  ) => (
    <TouchableOpacity
      activeOpacity={0.65}
      accessibilityRole="radio"
      accessibilityState={{
        checked: selected,
      }}
      onPress={onPress}
      style={styles.menuRow}
    >
      <Ionicons
        name={icon}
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
        {label}
      </Text>

      {selected && (
        <Ionicons
          name="checkmark"
          size={21}
          color={colors.accent}
        />
      )}
    </TouchableOpacity>
  );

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
      <MenuTrigger>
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
            width: 280,
            borderRadius: 14,
            paddingVertical: 6,
            backgroundColor: colors.elevated,
          },
        }}
      >
        <Text
          style={[
            styles.heading,
            { color: colors.text },
          ]}
        >
          Sort Library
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

        {SORT_FIELDS.map(item => (
          <React.Fragment key={item.field}>
            {renderRow(
              LIBRARY_SORT_LABELS[item.field],
              item.icon,
              value.field === item.field,
              () =>
                handleFieldChange(item.field)
            )}
          </React.Fragment>
        ))}

        <View
          style={[
            styles.separator,
            {
              backgroundColor:
                colors.separator,
            },
          ]}
        />

        <Text
          style={[
            styles.sectionHeading,
            {
              color: colors.secondaryText,
            },
          ]}
        >
          Sort order
        </Text>

        {renderRow(
          getDirectionLabel(
            value.field,
            "asc"
          ),
          "arrow-up-outline",
          value.direction === "asc",
          () =>
            onChange({
              ...value,
              direction: "asc",
            })
        )}

        {renderRow(
          getDirectionLabel(
            value.field,
            "desc"
          ),
          "arrow-down-outline",
          value.direction === "desc",
          () =>
            onChange({
              ...value,
              direction: "desc",
            })
        )}
      </MenuOptions>
    </Menu>
  );
};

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

  sectionHeading: {
    fontSize: 13,
    fontWeight: "500",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
    marginHorizontal: 12,
  },

  menuRow: {
    minHeight: 44,
    paddingHorizontal: 16,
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

export default LibrarySortMenu;
