
import React, { useMemo, useState } from "react";

import {
  View,
  Text,
  Platform,
  StyleSheet,
  ScrollView,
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

import ReaderDisplayOptions, {
  type ReaderDisplayOptionsProps,
} from "./ReaderDisplayOptions";

import ReaderJumpToPage, {
  type JumpToPageSelection,
} from "./ReaderJumpToPage";

import { useAppTheme } from "../../utils/theme/useAppTheme";
import { ThemeColors } from "../../utils/theme/types";

const { Popover } = renderers;

type IconName = keyof typeof Ionicons.glyphMap;

export type ReaderToolAction =
  | "jump"
  | "score-settings"
  | "setlist-settings"
  | "global-settings"
  | "favorite"
  | "export-save"
  | "export-share";

interface ReaderToolsMenuProps
  extends ReaderDisplayOptionsProps {

  currentPage: number;
  totalPages: number;
  minimumPage: number;
  maximumPage: number;

  hasSetlist?: boolean;
  exportBusy?: boolean;
  disabled?: boolean;

  onOpen?: () => void;
  onClose?: () => void;

  onSelectAction: (
    action: ReaderToolAction
  ) => void;

  onJumpToPage: (page: number) => void;

  isFavourite?: boolean;
  favouriteBusy?: boolean;
}

interface ToolItemProps {
  icon: IconName;
  iconColor?: string;
  label: string;
  sublabel?: string;
  action: ReaderToolAction;
  disabled?: boolean;
}

const ToolItem = ({
  icon,
  iconColor,
  label,
  sublabel,
  action,
  disabled = false,
}: ToolItemProps) => {
  const { colors } = useAppTheme();
  const styles = useMemo(
    () => createStyles(colors),
    [colors]
  );
  return (
    <MenuOption
      value={action}
      disabled={disabled}
      customStyles={{
        optionWrapper: {
          padding: 0,
        },
      }}
    >
      <View
        style={[
          styles.item,
          disabled && styles.disabledItem,
        ]}
      >
        <View style={styles.itemIcon}>
          <Ionicons
            name={icon}
            size={22}
            color={
                disabled
                    ? colors.tertiaryText
                    : iconColor ?? colors.accent
            }
          />
        </View>

        <View style={styles.itemDetails}>
          <Text style={styles.itemLabel}>
            {label}
          </Text>

          {sublabel && (
            <Text style={styles.itemSublabel}>
              {sublabel}
            </Text>
          )}
        </View>

        {!disabled && (
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.tertiaryText}
          />
        )}
      </View>
    </MenuOption>
  );
};

const ToolSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => {
  const { colors } = useAppTheme();
  const styles = useMemo(
    () => createStyles(colors),
    [colors]
  );
  return (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>
      {title.toUpperCase()}
    </Text>

    {children}
  </View>
)};

const ReaderToolsMenu = ({
  hasSetlist = false,
  exportBusy = false,
  disabled = false,

  displayMode,
  coverOffset,
  orientationLock,

  onDisplayModeChange,
  onCoverOffsetChange,
  onOrientationChange,

  onOpen,
  onClose,
  onSelectAction,

  currentPage,
    totalPages,
    minimumPage,
    maximumPage,
    onJumpToPage,
    isFavourite = false,
    favouriteBusy = false,
}: ReaderToolsMenuProps) => {
  const { width, height } =
    useWindowDimensions();

  const { colors } = useAppTheme();
  const styles = useMemo(
    () => createStyles(colors),
    [colors]
  );

  const [activeView, setActiveView] =
    useState<"tools" | "display" | "jump" | "export">(
        "tools"
    );

  const menuWidth = Math.min(
    330,
    width - 24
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

      onOpen={() => {
        setActiveView("tools");
        onOpen?.();
      }}

      onClose={() => {
        setActiveView("tools");
        onClose?.();
      }}

      onSelect={(
        selection:
            | ReaderToolAction
            | JumpToPageSelection
      ) => {
        if (typeof selection === "string") {
            onSelectAction(selection);
            return;
        }

        if (selection.type === "go-to-page") {
            onJumpToPage(selection.page);
        }
      }}
    >
      {/* TOOLBAR BUTTON */}

      <MenuTrigger
        disabled={disabled}
        customStyles={{
          triggerWrapper: [
            styles.trigger,
            disabled && {
              opacity: 0.35,
            },
          ],
        }}
      >
        <Ionicons
          name="briefcase-outline"
          size={24}
          color={colors.accent}
          accessibilityLabel="Reader tools"
        />
      </MenuTrigger>

      {/* POPOVER */}

      <MenuOptions
        customStyles={{
          optionsContainer: {
            width: menuWidth,
            borderRadius: 14,
            backgroundColor: colors.elevated,
            elevation: 10,
          },
        }}
      >
        <View style={styles.container}>

          {/* HEADER */}
            
            <View style={styles.header}>
            {activeView !== "tools" ? (
                <View style={styles.headerNavigation}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => setActiveView("tools")}
                    accessibilityLabel="Back to tools"
                >
                    <Ionicons
                    name="chevron-back"
                    size={23}
                    color={colors.accent}
                    />
                </TouchableOpacity>

                <Text style={styles.heading}>
                    {activeView === "display"
                    ? "Display Options"
                    : activeView === "export" ? "Export Score" : "Jump to Page"}
                </Text>
                </View>
            ) : (
                <>
                <Text style={styles.heading}>
                    Tools
                </Text>

                <Ionicons
                    name="briefcase-outline"
                    size={22}
                    color={colors.accent}
                />
                </>
            )}
            </View>

            <ScrollView
                style={{
                    maxHeight: Math.min(
                    560,
                    height * 0.65
                    ),
                }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                >
            {activeView === "display" ? (
                <ReaderDisplayOptions

                displayMode={displayMode}
                coverOffset={coverOffset}
                orientationLock={orientationLock}

                onDisplayModeChange={
                    onDisplayModeChange
                }

                onCoverOffsetChange={
                    onCoverOffsetChange
                }

                onOrientationChange={
                    onOrientationChange
                }
                />
            ) : activeView === "jump" ? (
                <ReaderJumpToPage
                currentPage={currentPage}
                totalPages={totalPages}
                minimumPage={minimumPage}
                maximumPage={maximumPage}
                />
            ) : activeView === "export" ? (
                <ToolSection title="Original PDF">
                    <Text style={styles.exportDescription}>
                      Export the full source PDF without AriaScore annotations, including when reading a setlist excerpt.
                    </Text>
                    {Platform.OS === "android" && (
                      <ToolItem
                        icon="folder-open-outline"
                        label="Save to folder"
                        action="export-save"
                        disabled={exportBusy}
                      />
                    )}
                    <ToolItem
                      icon="share-outline"
                      label="Share PDF"
                      action="export-share"
                      disabled={exportBusy}
                    />
                </ToolSection>
            ) : (
                <>

                    {/* DOCUMENT */}

                    <ToolSection title="Document">
                    
                    <TouchableOpacity
                    style={styles.item}
                    activeOpacity={0.7}
                    onPress={() => setActiveView("jump")}
                    accessibilityRole="button"
                    accessibilityLabel="Jump to page"
                    >
                    <View style={styles.itemIcon}>
                        <Ionicons
                        name="grid-outline"
                        size={22}
                        color={colors.accent}
                        />
                    </View>

                    <View style={styles.itemDetails}>
                        <Text style={styles.itemLabel}>
                        Jump to Page
                        </Text>

                        <Text style={styles.itemSublabel}>
                        Page {currentPage} of {totalPages}
                        </Text>
                    </View>

                    <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={colors.tertiaryText}
                    />
                    </TouchableOpacity>

                    <ToolItem
                        icon={
                            isFavourite
                            ? "star"
                            : "star-outline"
                        }

                        iconColor={
                            isFavourite
                            ? colors.favourite
                            : undefined
                        }

                        label={
                            isFavourite
                            ? "Remove from Favourites"
                            : "Add to Favourites"
                        }

                        action="favorite"

                        disabled={favouriteBusy}
                    />

                    <TouchableOpacity
                        style={[styles.item, exportBusy && styles.disabledItem]}
                        disabled={exportBusy}
                        onPress={() => setActiveView("export")}
                        accessibilityRole="button"
                        accessibilityLabel="Export Score"
                    >
                        <View style={styles.itemIcon}>
                            <Ionicons name="share-outline" size={22} color={colors.accent} />
                        </View>
                        <View style={styles.itemDetails}>
                            <Text style={styles.itemLabel}>Export Score</Text>
                            <Text style={styles.itemSublabel}>{exportBusy ? "Exporting…" : "Original PDF"}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={colors.tertiaryText} />
                    </TouchableOpacity>
                    </ToolSection>

                    <View style={styles.divider} />

                    {/* DISPLAY */}
                    
                    <ToolSection title="Display">
                        <TouchableOpacity
                            style={styles.item}
                            activeOpacity={0.7}
                            onPress={() => setActiveView("display")}
                            accessibilityRole="button"
                            accessibilityLabel="Display options"
                        >
                            <View style={styles.itemIcon}>
                            <Ionicons
                                name="albums-outline"
                                size={22}
                                color={colors.accent}
                            />
                            </View>

                            <View style={styles.itemDetails}>
                            <Text style={styles.itemLabel}>
                                Display Options
                            </Text>

                            <Text style={styles.itemSublabel}>
                                {displayMode === "single"
                                ? "Single page"
                                : "Two pages"}

                                {" · "}

                                {orientationLock === "auto"
                                ? "Auto rotate"
                                : orientationLock === "portrait"
                                    ? "Portrait"
                                    : "Landscape"}
                            </Text>
                            </View>

                            <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={colors.tertiaryText}
                            />
                        </TouchableOpacity>
                    </ToolSection>


                    <View style={styles.divider} />

                    {/* SETTINGS */}

                    <ToolSection title="Settings">
                    <ToolItem
                        icon="document-text-outline"
                        label="Score Settings"
                        action="score-settings"
                    />

                    {hasSetlist && (
                        <ToolItem
                        icon="list-outline"
                        label="Setlist Settings"
                        action="setlist-settings"
                        />
                    )}

                    <ToolItem
                        icon="settings-outline"
                        label="Global Settings"
                        action="global-settings"
                    />
                    </ToolSection>
                    </>
                )}
            </ScrollView>
        </View>
      </MenuOptions>
    </Menu>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  container: {
    padding: 12,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
  },

  heading: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.text,
  },

  section: {
    paddingVertical: 6,
  },

  sectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: 0.7,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
  },

  item: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 46,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 10,
    borderRadius: 8,
  },

  itemIcon: {
    width: 28,
    alignItems: "center",
    justifyContent: "center",
  },

  itemDetails: {
    flex: 1,
    minWidth: 0,
  },

  itemLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.text,
  },

  itemSublabel: {
    fontSize: 12,
    color: colors.secondaryText,
    marginTop: 3,
  },

  exportDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.secondaryText,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },

  disabledItem: {
    opacity: 0.55,
  },

  divider: {
    height: 1,
    backgroundColor: colors.surfaceSecondary,
    marginVertical: 4,
  },

  headerNavigation: {
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
},

backButton: {
  width: 28,
  height: 32,
  alignItems: "center",
  justifyContent: "center",
},
});

export default ReaderToolsMenu;
