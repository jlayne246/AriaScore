
import React from "react";

import {
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
  TouchableOpacity,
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

type IconName =
  React.ComponentProps<typeof Ionicons>["name"];

export type DashboardMenuAction =
  | "CreateEvent"
  | "Settings"
  | "Backups"
  | "About"
  | "FaceGestureDebug"
  | "AnnotationTest";

interface DashboardMenuProps {
  onSelect: (
    action: DashboardMenuAction
  ) => void;
}

interface DashboardMenuItemProps {
  icon: IconName;
  label: string;
  action: DashboardMenuAction;
}

const DashboardMenuItem = ({
  icon,
  label,
  action,
}: DashboardMenuItemProps) => {
  const { colors } = useAppTheme();

  return (
    <MenuOption
      value={action}
      customStyles={{
        optionWrapper: {
          padding: 0,
        },
      }}
    >
      <View style={styles.menuItem}>
        <Ionicons
          name={icon}
          size={22}
          color={colors.accent}
        />

        <Text
          style={[
            styles.menuItemLabel,
            {
              color: colors.text,
            },
          ]}
        >
          {label}
        </Text>
      </View>
    </MenuOption>
  );
};

const DashboardMenu = ({
  onSelect,
}: DashboardMenuProps) => {
  const { colors } = useAppTheme();

  const { width } =
    useWindowDimensions();

  return (
    <Menu
      renderer={Popover}
      rendererProps={{
        placement: "bottom",
        anchorStyle: {
          backgroundColor:
            colors.elevated,
        },
      }}
      onSelect={onSelect}
    >
      <MenuTrigger
            customStyles={{
                triggerWrapper: styles.trigger,
                TriggerTouchableComponent: TouchableOpacity,
                triggerTouchable: {
                accessibilityLabel: "Application menu",
                accessibilityRole: "button",
                },
            }}
        >
        <Ionicons
          name="menu-outline"
          size={28}
          color={colors.accent}
        />
      </MenuTrigger>

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: Math.min(
              280,
              width - 24
            ),
            backgroundColor:
              colors.elevated,
            borderRadius: 14,
            paddingVertical: 6,
          },
        }}
      >
        <DashboardMenuItem
          icon="calendar-outline"
          label="Create Event"
          action="CreateEvent"
        />

        <DashboardMenuItem
          icon="settings-outline"
          label="Settings"
          action="Settings"
        />

        <DashboardMenuItem
          icon="cloud-download-outline"
          label="Backup & Restore"
          action="Backups"
        />

        <DashboardMenuItem
          icon="information-circle-outline"
          label="About AriaScore"
          action="About"
        />

        {__DEV__ && (
          <>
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
                styles.sectionLabel,
                {
                  color:
                    colors.secondaryText,
                },
              ]}
            >
              DEVELOPER TOOLS
            </Text>

            <DashboardMenuItem
              icon="scan-outline"
              label="Face Gesture Debugging"
              action="FaceGestureDebug"
            />

            <DashboardMenuItem
              icon="create-outline"
              label="Annotation Test"
              action="AnnotationTest"
            />
          </>
        )}
      </MenuOptions>
    </Menu>
  );
};

const styles = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  menuItem: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },

  menuItemLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginVertical: 6,
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.5,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
});

export default DashboardMenu;
