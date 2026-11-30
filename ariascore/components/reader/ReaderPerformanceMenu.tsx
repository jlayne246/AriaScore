
import React, {
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  Switch,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  Menu,
  MenuTrigger,
  MenuOptions,
  renderers,
} from "react-native-popup-menu";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  ReaderContext,
} from "../../types";

import ReaderPerformanceNotes from "./ReaderPerformanceNotes";

import MusicStandIcon from "../icons/MusicStandIcon";

const { Popover } = renderers;

interface Props {
  context?: ReaderContext;
  scoreTitle?: string;

  performanceMode: boolean;
  handsFreeGestures: boolean;
  handsFreeAvailable: boolean;
  keepScreenAwake: boolean;

  disabled?: boolean;

  onTogglePerformanceMode: () => void;

  onChangeHandsFreeGestures: (
    enabled: boolean
  ) => void;

  onChangeKeepScreenAwake: (
    enabled: boolean
  ) => void;

  onOpen?: () => void;
  onClose?: () => void;
}

interface ToggleRowProps {
  icon: keyof typeof Ionicons.glyphMap;

  title: string;
  description?: string;

  value: boolean;
  disabled?: boolean;

  onChange: (value: boolean) => void;
}

function PerformanceToggleRow({
  icon,
  title,
  description,
  value,
  disabled = false,
  onChange,
}: ToggleRowProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.toggleRow,
        {
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Ionicons
        name={icon}
        size={23}
        color={
          disabled
            ? colors.disabledText
            : colors.accent
        }
      />

      <View style={styles.details}>
        <Text
          style={[
            styles.rowTitle,
            {
              color: colors.text,
            },
          ]}
        >
          {title}
        </Text>

        {!!description && (
          <Text
            style={[
              styles.rowSubtitle,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {description}
          </Text>
        )}
      </View>

      <Switch
        accessibilityLabel={title}

        value={value}
        disabled={disabled}

        onValueChange={onChange}

        thumbColor={
          value
            ? colors.accent
            : colors.thumbInactive
        }

        trackColor={{
          false: colors.trackInactive,
          true: colors.trackActive,
        }}
      />
    </View>
  );
}

export default function ReaderPerformanceMenu({
  context,
  scoreTitle,

  performanceMode,
  handsFreeGestures,
  handsFreeAvailable,
  keepScreenAwake,

  disabled = false,

  onTogglePerformanceMode,
  onChangeHandsFreeGestures,
  onChangeKeepScreenAwake,

  onOpen,
  onClose,
}: Props) {
  const { colors } = useAppTheme();

  const { width, height } =
    useWindowDimensions();

  const [open, setOpen] =
    useState(false);

  const menuRef = useRef<Menu>(null);

  const pendingModeToggleRef =
    useRef(false);

  const handleOpen = () => {
    setOpen(true);
    onOpen?.();
  };

  const handleClose = () => {
    setOpen(false);

    onClose?.();

    if (pendingModeToggleRef.current) {
      pendingModeToggleRef.current = false;

      onTogglePerformanceMode();
    }
  };

  const handlePerformanceModeToggle = () => {
    if (!menuRef.current) return;

    pendingModeToggleRef.current = true;

    menuRef.current.close();
  };

  const activeEntry =
    context?.entries[
      context.currentIndex - 1
    ];

  const hasNotes = Boolean(
    context?.setlistNotes?.trim() ||
    activeEntry?.notes?.trim()
  );

  return (
    <Menu
      ref={menuRef}

      renderer={Popover}

      rendererProps={{
        placement: "bottom",
        anchorStyle: {
          backgroundColor:
            colors.elevated,
        },
      }}

      onOpen={handleOpen}
      onClose={handleClose}
    >
      <MenuTrigger
        disabled={disabled}

        customStyles={{
          triggerTouchable: {
            accessibilityRole: "button",
            accessibilityLabel:
              "Performance",
          },

          triggerWrapper: [
            styles.trigger,

            (performanceMode || open) && {
              backgroundColor:
                colors.selectedBackground,
            },

            disabled && {
              opacity: 0.35,
            },
          ],
        }}
      >
        <View>
          <MusicStandIcon
            size={24}
            color={colors.accent}
          />

          {hasNotes && (
            <View
              style={[
                styles.indicator,
                {
                  backgroundColor:
                    colors.accent,

                  borderColor:
                    colors.readerChrome,
                },
              ]}
            />
          )}
        </View>
      </MenuTrigger>

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: Math.min(
              380,
              width - 24
            ),

            borderRadius: 14,

            backgroundColor:
              colors.elevated,
          },
        }}
      >
        <View style={styles.container}>
          <Text
            style={[
              styles.heading,
              {
                color: colors.text,
              },
            ]}
          >
            Performance
          </Text>

          <ScrollView
            style={{
              maxHeight: Math.min(
                560,
                height * 0.65
              ),
            }}
            showsVerticalScrollIndicator
          >
            <PerformanceToggleRow
              icon="flash-outline"

              title="Performance Mode"

              description="Distraction-free reading"

              value={performanceMode}

              onChange={
                handlePerformanceModeToggle
              }
            />

            <PerformanceToggleRow
              icon="scan-outline"

              title="Hands-free gestures"

              description={
                handsFreeAvailable
                  ? "Facial gesture page turning"
                  : "Temporarily unavailable"
              }

              value={handsFreeGestures}

              disabled={
                !handsFreeAvailable
              }

              onChange={
                onChangeHandsFreeGestures
              }
            />

            <PerformanceToggleRow
              icon="sunny-outline"

              title="Keep screen awake"

              description={
                performanceMode
                  ? "Enabled in Performance Mode"
                  : "Prevent screen timeout"
              }

              value={keepScreenAwake}

              disabled={performanceMode}

              onChange={
                onChangeKeepScreenAwake
              }
            />

            {!!context?.setlistId && (
              <>
                <View
                  style={[
                    styles.divider,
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
                      color:
                        colors.secondaryText,
                    },
                  ]}
                >
                  Performance Notes
                </Text>

                <ReaderPerformanceNotes
                  context={context}
                  scoreTitle={scoreTitle}
                  active={open}
                  collapsible
                />
              </>
            )}
          </ScrollView>
        </View>
      </MenuOptions>
    </Menu>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  indicator: {
    position: "absolute",
    width: 9,
    height: 9,
    borderRadius: 5,
    top: -2,
    right: -3,
    borderWidth: 1,
  },

  container: {
    padding: 14,
  },

  heading: {
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 12,
  },

  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 62,
    paddingVertical: 8,
    gap: 12,
  },

  details: {
    flex: 1,
    gap: 3,
  },

  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },

  rowSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 14,
  },

  sectionHeading: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 14,
  },
});
