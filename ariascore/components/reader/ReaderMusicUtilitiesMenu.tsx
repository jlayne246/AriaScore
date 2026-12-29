
import React, { useEffect, useMemo, useRef, useState } from "react";

import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from "react-native";

import {
  Ionicons,
  MaterialCommunityIcons,
} from "@expo/vector-icons";

import {
  Menu,
  MenuTrigger,
  MenuOptions,
  MenuOption,
  renderers,
} from "react-native-popup-menu";

import { AudioLibraryContent, type AudioLibraryStore } from "./AudioLibraryContent";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import { ThemeColors } from "../../utils/theme/types";

const { Popover } = renderers;

export type MusicUtilityAction =
  | "metronome"
  | "pitch-tuner"
  | "keyboard"
  | "audio-playback"
  | "audio-recording";

export interface AudioLibraryMenuProps {
  audioLibraryStore?: AudioLibraryStore;
  onOpenAudioLibrary?: (close: () => void) => void;
  onCloseAudioLibrary?: () => void;
}

interface ReaderMusicUtilitiesMenuProps extends AudioLibraryMenuProps {
  disabled?: boolean;

  onOpen?: () => void;
  onClose?: () => void;

  onSelectAction?: (
    action: MusicUtilityAction
  ) => void;
}

interface UtilityItemProps {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;

  label: string;
  description: string;
  action: MusicUtilityAction;


  available?: boolean;
}

const UtilityItem = ({
  icon,
  label,
  description,
  action,
  available = false,
}: UtilityItemProps) => {
  const {colors} = useAppTheme();
  const styles = useMemo(
    () => createStyles(colors),
    [colors]
  );
  return (
    <MenuOption
      value={action}
      disabled={!available}
      customStyles={{
        optionWrapper: {
          padding: 0,
        },
      }}
    >
      <View
        style={[
          styles.item,
          !available && styles.disabledItem,
        ]}
      >
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons
            name={icon}
            size={25}
            color={colors.accent}
          />
        </View>

        <View style={styles.details}>
          <Text style={styles.itemLabel}>
            {label}
          </Text>

          <Text style={styles.description}>
            {description}
          </Text>

          {!available && (
            <Text style={styles.comingSoon}>
              Coming soon
            </Text>
          )}
        </View>

        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.tertiaryText}
        />
      </View>
    </MenuOption>
  );
};

export function isMusicUtilityAction(action: string): action is MusicUtilityAction {
  return action === "metronome" || action === "keyboard" ||
    action === "pitch-tuner" || action === "audio-playback" ||
    action === "audio-recording";
}

export function ReaderMusicUtilityItems({ available }: { available: boolean }) {
  return (
    <>
    <UtilityItem
      icon="metronome"
      label="Metronome"
      description="Tempo and time signature"
      action="metronome"
      available={available}
    />

    <UtilityItem
      icon="piano"
      label="Keyboard"
      description="Scrollable virtual piano"
      action="keyboard"
      available={available}
    />

    <UtilityItem
      icon="tune"
      label="Pitch & Tuner"
      description="Reference tones and chromatic tuner"
      action="pitch-tuner"
      available={available}
    />

    <UtilityItem
      icon="headphones"
      label="Associated Audio"
      description="Choose or manage practice tracks"
      action="audio-playback"
      available={available}
    />

    <UtilityItem
      icon="microphone-outline"
      label="Audio Recording"
      description="Record rehearsals and performances"
      action="audio-recording"
      available={available}
    />
    </>
  );
}

const ReaderMusicUtilitiesMenu = ({
  disabled = false,
  onOpen,
  onClose,
  onSelectAction,
  audioLibraryStore, onOpenAudioLibrary, onCloseAudioLibrary,
}: ReaderMusicUtilitiesMenuProps) => {
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();

  const styles = useMemo(
      () => createStyles(colors),
      [colors]
    );

  const menuWidth = Math.min(
    340,
    width - 24
  );

  const menuRef = useRef<Menu>(null);
  const [audioOpen,setAudioOpen] = useState(false);
  const audioOpenRef=useRef(false);
  const leaveAudio=()=>{if(!audioOpenRef.current)return;audioOpenRef.current=false;setAudioOpen(false);onCloseAudioLibrary?.();};
  useEffect(()=>()=>{if(audioOpenRef.current)onCloseAudioLibrary?.();},[]);
  const pendingAction = useRef<MusicUtilityAction | null>(null);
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

      onOpen={onOpen}
      onClose={() => {
        leaveAudio();
        const action = pendingAction.current;
        pendingAction.current = null;
        onClose?.();
        if (action) onSelectAction?.(action);
      }}

      onSelect={(action: MusicUtilityAction) => {
        if(action==="audio-playback"&&audioLibraryStore&&onOpenAudioLibrary){
          audioOpenRef.current=true;setAudioOpen(true);
          onOpenAudioLibrary(()=>{void menuRef.current?.close();});
          return false;
        }
        pendingAction.current = action;
      }}
    >
      {/* TOOLBAR BUTTON */}

      <MenuTrigger
        disabled={disabled}
        customStyles={{
          triggerWrapper: {
            ...styles.trigger,
            opacity: disabled ? 0.35 : 1,
          },
        }}
      >
        <Ionicons
          name="musical-notes-outline"
          size={24}
          color={colors.accent}
          accessibilityLabel="Music Utilities"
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
          <View style={styles.header}>
            <Text style={styles.heading}>
              {audioOpen?"Associated Audio":"Music Utilities"}
            </Text>

            {audioOpen?<TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to music utilities" onPress={leaveAudio} style={{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"}}><Ionicons name="chevron-back" size={22} color={colors.accent}/></TouchableOpacity>:<Ionicons name="musical-notes-outline" size={22} color={colors.accent}/>}
          </View>

          <View style={styles.divider} />

          {audioOpen&&audioLibraryStore?<ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:height*0.6}}><AudioLibraryContent store={audioLibraryStore}/></ScrollView>:<ReaderMusicUtilityItems available={!!onSelectAction} />}
        </View>
      </MenuOptions>
    </Menu>
  );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    borderRadius: 8,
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
  },

  heading: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.text,
  },

  divider: {
    height: 1,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: 6,
  },

  item: {
    flexDirection: "row",
    alignItems: "center",

    paddingHorizontal: 6,
    paddingVertical: 12,

    borderRadius: 8,
    gap: 12,
  },

  disabledItem: {
    opacity: 0.5,
  },

  iconContainer: {
    width: 32,
    alignItems: "center",
    justifyContent: "center",
  },

  details: {
    flex: 1,
    minWidth: 0,
  },

  itemLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },

  description: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.secondaryText,
    marginTop: 3,
  },

  comingSoon: {
    fontSize: 11,
    color: colors.secondaryText,
    fontStyle: "italic",
    marginTop: 4,
  },
});

export default ReaderMusicUtilitiesMenu;
