
import React, { useEffect, useMemo, useRef, useState } from "react";

import {
  View,
  Text,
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

import { AudioLibraryContent } from "./AudioLibraryContent";
import type { Annotation } from "../../src/services/annotations/types";
import { ReaderMusicUtilityItems, isMusicUtilityAction, type MusicUtilityAction, type AudioLibraryMenuProps } from "./ReaderMusicUtilitiesMenu";
import ScoreExportFlow, { type ExportStage } from "./ScoreExportFlow";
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
  | "favorite";

interface ReaderToolsMenuProps
  extends ReaderDisplayOptionsProps, AudioLibraryMenuProps {

  scoreUri: string;
  scoreTitle: string;
  scoreAttribution?: string;
  scoreThumbnail?: string;
  scoreAnnotations: Annotation[];
  scoreMusicId: number;
  requestScoreThumbnail: () => void;
  currentPage: number;
  totalPages: number;
  minimumPage: number;
  maximumPage: number;

  hasSetlist?: boolean;
  disabled?: boolean;

  onOpen?: () => void;
  onClose?: () => void;

  onSelectAction: (
    action: ReaderToolAction
  ) => void;

  onSelectMusicUtility?: (action: MusicUtilityAction) => void;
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
  scoreUri,
  scoreTitle,
  scoreAttribution,
  scoreThumbnail,
  scoreAnnotations,
  scoreMusicId,
  requestScoreThumbnail,
  hasSetlist = false,
  disabled = false,

  displayMode,
  pageColorMode,
  onPageColorModeChange,
  coverOffset,
  orientationLock,

  onDisplayModeChange,
  onCoverOffsetChange,
  onOrientationChange,

  onOpen,
  onClose,
  onSelectAction,
  onSelectMusicUtility,
  audioLibraryStore, onOpenAudioLibrary, onCloseAudioLibrary,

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
    useState<"tools" | "display" | "jump" | "export" | "music" | "audio">(
        "tools"
    );

  const [exportStage, setExportStage] = useState<ExportStage>("format");
  const [exportFormat, setExportFormat] = useState<"pdf" | "annotated">("pdf");
  const [exportBusy, setExportBusy] = useState(false);
  const exportLock = useRef(false);
  const menuRef = useRef<Menu>(null);
  const audioOpenRef=useRef(false);
  const leaveAudio=()=>{if(!audioOpenRef.current)return;audioOpenRef.current=false;onCloseAudioLibrary?.();};
  useEffect(()=>()=>{if(audioOpenRef.current)onCloseAudioLibrary?.();},[]);
  const pendingMusicAction = useRef<MusicUtilityAction | null>(null);
  const menuWidth = Math.min(
    activeView === "export" ? 400 : 330,
    width - 24
  );

  return (
    <Menu
      ref={menuRef}
      renderer={Popover}
      rendererProps={{
        placement: "bottom",
        anchorStyle: {
          backgroundColor: colors.elevated,
        },
      }}

      onOpen={() => {
        pendingMusicAction.current = null;
        setActiveView("tools");
        setExportStage("format");
        onOpen?.();
      }}

      onClose={() => {
        leaveAudio();
        const action = pendingMusicAction.current;
        pendingMusicAction.current = null;
        setActiveView("tools");
        onClose?.();
        if (action) onSelectMusicUtility?.(action);
      }}

      onSelect={(
        selection:
            | ReaderToolAction
            | MusicUtilityAction
            | JumpToPageSelection
      ) => {
        if (typeof selection === "string") {
            if (isMusicUtilityAction(selection)) {
              if(selection==="audio-playback"&&audioLibraryStore&&onOpenAudioLibrary){
                audioOpenRef.current=true;setActiveView("audio");
                onOpenAudioLibrary(()=>{void menuRef.current?.close();});
                return false;
              }
              pendingMusicAction.current = selection;
            } else {
              onSelectAction(selection);
            }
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
                    disabled={activeView === "export" && exportBusy}
                    onPress={() => {
                      if (activeView === "audio") {leaveAudio();setActiveView("music");}
                      else if (activeView !== "export") setActiveView("tools");
                      else if (exportStage === "destination") setExportStage("options");
                      else if (exportStage === "options") setExportStage("format");
                      else setActiveView("tools");
                    }}
                    accessibilityLabel="Back"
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
                    : activeView === "export" ? ({ format: "Export Score", options: exportFormat === "annotated" ? "Annotated PDF" : "PDF", destination: exportFormat === "annotated" ? "Export Annotated PDF" : "Export PDF", complete: "Export Complete" }[exportStage]) : activeView === "music" ? "Music Utilities" : activeView === "audio" ? "Associated Audio" : "Jump to Page"}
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
                pageColorMode={pageColorMode}
                onPageColorModeChange={onPageColorModeChange}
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
            ) : activeView === "audio" && audioLibraryStore ? (
                <AudioLibraryContent store={audioLibraryStore}/>
            ) : activeView === "music" ? (
                <ReaderMusicUtilityItems available={!!onSelectMusicUtility} />
            ) : activeView === "export" ? (
                <ScoreExportFlow uri={scoreUri} title={scoreTitle} attribution={scoreAttribution} totalPages={totalPages}
                  thumbnailUri={scoreThumbnail} annotations={scoreAnnotations} musicId={scoreMusicId}
                  format={exportFormat} onFormatChange={setExportFormat} currentPage={currentPage} minimumPage={minimumPage} maximumPage={maximumPage}
                  stage={exportStage} onStageChange={setExportStage}
                  lockRef={exportLock} onBusyChange={setExportBusy}
                  onExit={() => setActiveView("tools")} />
            ) : (
                <>

                    {width < 600 && onSelectMusicUtility && (
                      <>
                        <TouchableOpacity
                          style={styles.item}
                          activeOpacity={0.7}
                          onPress={() => setActiveView("music")}
                          accessibilityRole="button"
                          accessibilityLabel="Music Utilities"
                        >
                          <View style={styles.itemIcon}>
                            <Ionicons name="musical-notes-outline" size={22} color={colors.accent} />
                          </View>
                          <View style={styles.itemDetails}>
                            <Text style={styles.itemLabel}>Music Utilities</Text>
                            <Text style={styles.itemSublabel}>Metronome, keyboard, tuner and audio</Text>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={colors.tertiaryText} />
                        </TouchableOpacity>
                        <View style={styles.divider} />
                      </>
                    )}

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

                    <TouchableOpacity style={styles.item} disabled={exportBusy}
                      onPress={() => { if (!exportLock.current) { requestScoreThumbnail(); setExportStage("format"); setActiveView("export"); } }}
                      accessibilityRole="button" accessibilityLabel="Export Score">
                      <View style={styles.itemIcon}><Ionicons name="share-outline" size={22} color={colors.accent} /></View>
                      <View style={styles.itemDetails}><Text style={styles.itemLabel}>Export Score</Text></View>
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
