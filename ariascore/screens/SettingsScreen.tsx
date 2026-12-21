import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, DeviceEventEmitter, ScrollView, TouchableOpacity, View, Text } from "react-native";

import { ReaderSettings } from "../utils/settings/types";
import { getResolvedReaderSettings } from "../utils/settings/resolver";
import { saveGlobalReaderSetting } from "../utils/settings/repository";

import SettingsSection from "../components/settings/SettingsSection";
import SettingsToggleRow from "../components/settings/SettingsToggleRow";
import SettingsSegmentedRow from "../components/settings/SettingsSegmentedRow";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import SetlistDialog from "../components/setlists/SetlistDialog";

import CloudLibrarySection from "../components/settings/CloudLibrarySection";
import { useAppTheme } from "../utils/theme/useAppTheme";
import { REPLAY_ONBOARDING } from '../components/Onboarding';
import { ThemePreference } from "../utils/theme/types";

const SettingsScreen = () => {
  const [notice,setNotice] = useState<{title:string;description:string}|null>(null);
  const [settings, setSettings] = useState<ReaderSettings>();

  const navigation =
      useNavigation();

  const {
    colors,
    preference,
    setPreference,
  } = useAppTheme();

  const updateGlobalSetting = async <K extends keyof ReaderSettings>(
    key: K,
    value: ReaderSettings[K]
  ) => {
    setSettings(prev => ({
      ...prev!,
      [key]: value,
    }));

    try {
      await saveGlobalReaderSetting(key, value);
    } catch (error) {
      console.error("Failed to save setting:", error);
    }
  };

  useEffect(() => {
    const load = async () => {
      setSettings(await getResolvedReaderSettings());
    };

    load();
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
        header: () => (
        <View
            style={{
            height: 92,
            backgroundColor: colors.background,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            justifyContent: 'flex-end',
            paddingHorizontal: 20,
            paddingBottom: 12,
            }}
        >
            <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}
            >
              <View
                    style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flex: 1,
                    }}
                >
                  <TouchableOpacity
                      onPress={() => navigation.goBack()}
                      style={{ marginRight: 12 }}
                      >
                      <Ionicons
                          name="chevron-back"
                          size={28}
                          color={colors.accent}
                      />
                      </TouchableOpacity>
                  <Text
                      style={{
                      fontSize: 24,
                      // fontWeight: '700',
                      color: colors.text,
                      fontWeight: '400',
                      }}
                  >
                      Settings
                  </Text>
                </View>
            </View>
        </View>
        ),
    });
    }, [navigation, colors]);

  if (!settings) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        padding: 20,
        paddingBottom: 40,
      }}
    >


      <SettingsSection title="Appearance">
        <SettingsSegmentedRow<ThemePreference>
          title="Application Theme"
          subtitle="Choose how AriaScore appears."
          icon="color-palette-outline"
          value={preference}
          options={[
            {
              label: "System",
              value: "system",
            },
            {
              label: "Light",
              value: "light",
            },
            {
              label: "Dark",
              value: "dark",
            },
          ]}
          onValueChange={value => {
            void setPreference(value).catch(() => {
              setNotice({title:"Appearance",description:"The theme changed, but the preference could not be saved."});
            });
          }}
        />
      </SettingsSection>

      <CloudLibrarySection />

      <SettingsSection title="Reading">
        <SettingsToggleRow
          title="Keep Screen Awake"
          subtitle="Prevent the tablet from sleeping while reading."
          value={settings.keepScreenAwake}
          onValueChange={value =>
            updateGlobalSetting("keepScreenAwake", value)
          }
          icon="moon-outline"
        />

        <SettingsToggleRow
          title="Resume Last Page"
          subtitle="Open each score where you last left off."
          value={settings.resumeLastPage}
          onValueChange={value =>
            updateGlobalSetting("resumeLastPage", value)
          }
          icon="bookmark-outline"
        />

        <SettingsToggleRow
          title="Auto-hide Controls"
          subtitle="Hide reader controls after a few seconds."
          value={settings.autoHideControls}
          onValueChange={value =>
            updateGlobalSetting("autoHideControls", value)
          }
          icon="eye-off-outline"
        />
      </SettingsSection>

      <SettingsSection title="Page Turning">
        <SettingsToggleRow
          title="Tap Zones"
          subtitle="Tap the left and right edges to turn pages."
          value={settings.tapZones}
          onValueChange={value =>
            updateGlobalSetting("tapZones", value)
          }
          icon="hand-left-outline"
        />

        <SettingsToggleRow
          title="Swipe Navigation"
          subtitle="Swipe between pages when supported."
          value={settings.swipeNavigation}
          onValueChange={value =>
            updateGlobalSetting("swipeNavigation", value)
          }
          icon="swap-horizontal-outline"
        />

        <SettingsSegmentedRow
            title="Page Animation"
            subtitle="Choose the page transition style."
            value={settings.pageAnimation}
            options={[
                { label: "Slide", value: "slide" },
                { label: "Fade", value: "fade" },
                { label: "None", value: "none" },
            ]}
            onValueChange={value =>
                updateGlobalSetting("pageAnimation", value)
            }
            icon="layers-outline"
        />
      </SettingsSection>

      <SettingsSection title="Display">
        <SettingsSegmentedRow
            title="Default View Mode"
            subtitle="Choose how scores open by default."
            value={settings.viewMode}
            options={[
                { label: "Single", value: "single" },
                { label: "Double", value: "double" },
            ]}
            onValueChange={value =>
                updateGlobalSetting("viewMode", value)
            }
            icon="albums-outline"
        />
        <SettingsToggleRow
          title="Cover Offset"
          subtitle="Treat the first page as a cover in two-page view."
          value={settings.coverOffset}
          onValueChange={value =>
            updateGlobalSetting("coverOffset", value)
          }
          icon="book-outline"
        />

        <SettingsSegmentedRow
            title="Page Render Quality"
            subtitle="Sharper pages use more memory and may take longer to render."
            value={settings.pageRenderQuality}
            options={[
                { label: "Standard", value: "standard" },
                { label: "High", value: "high" },
                { label: "Ultra", value: "ultra" },
            ]}
            onValueChange={value =>
                updateGlobalSetting("pageRenderQuality", value)
            }
            icon="scan-outline"
        />
      </SettingsSection>

      <SettingsSection title="Performance">
        <SettingsToggleRow
          title="Performance Mode"
          subtitle="Use reader behaviour optimized for playing."
          value={settings.performanceMode}
          onValueChange={value =>
            updateGlobalSetting("performanceMode", value)
          }
          icon="flash-outline"
        />

        <SettingsToggleRow
          title="Facial Gestures"
          subtitle="Use facial gestures for hands-free page turning in Performance Mode. (Coming Soon)"
          value={settings.facialGestures}
          onValueChange={value =>
            updateGlobalSetting(
              "facialGestures",
              value,
            )
          }
          disabled={true}
          icon="happy-outline"
        />

        {settings.facialGestures && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              navigation.navigate(
                "FaceGestureCalibration" as never,
              );
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 14,
              borderTopWidth: 1,
              borderTopColor: colors.separator,
            }}
          >
            <View
              style={{
                width: 34,
                alignItems: "center",
              }}
            >
              <Ionicons
                name="scan-outline"
                size={21}
                color={colors.accent}
              />
            </View>

            <View
              style={{
                flex: 1,
                marginLeft: 10,
              }}
            >
              <Text
                style={{
                  fontSize: 16,
                  color: colors.text,
                  fontWeight: "500",
                }}
              >
                Facial Gesture Calibration
              </Text>

              <Text
                style={{
                  marginTop: 2,
                  fontSize: 13,
                  color: colors.secondaryText,
                }}
              >
                Set up or recalibrate hands-free page turning.
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={colors.tertiaryText}
            />
          </TouchableOpacity>
        )}
      </SettingsSection>
      <SettingsSection title="Help & Support">
        <TouchableOpacity accessibilityRole="button" onPress={() => DeviceEventEmitter.emit(REPLAY_ONBOARDING)} style={{flexDirection:"row",alignItems:"center",paddingVertical:14,paddingHorizontal:12}}>
          <View style={{width:34,alignItems:"center"}}><Ionicons name="help-circle-outline" size={21} color={colors.accent}/></View>
          <View style={{flex:1,marginLeft:10}}>
            <Text style={{fontSize:16,color:colors.text,fontWeight:"500"}}>Getting Started</Text>
            <Text style={{marginTop:2,fontSize:13,color:colors.secondaryText}}>Replay the AriaScore introduction.</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.tertiaryText}/>
        </TouchableOpacity>
        {[
          ["Reader","ariascore.readerGuide.v2"],
          ["Setlist Reader","ariascore.readerGuide.setlist.v1"],
          ["Library","ariascore.screenGuide.library.v1"],
          ["Setlists","ariascore.screenGuide.setlists.v1"],
          ["Setlist performance","ariascore.screenGuide.setlistPerform.v1"],
          ["Folder navigation","ariascore.screenGuide.setlistFolders.v1"],
        ].map(([label,key])=><TouchableOpacity key={key} accessibilityRole="button" onPress={async()=>{try{await AsyncStorage.removeItem(key);setNotice({title:"Tour reset",description:`${label} guidance will appear the next time you visit the relevant screen.`});}catch{setNotice({title:"Unable to reset tour",description:"Please try again."});}}} style={{flexDirection:"row",alignItems:"center",paddingVertical:14,paddingHorizontal:12}}><View style={{width:34,alignItems:"center"}}><Ionicons name="refresh-outline" size={21} color={colors.accent}/></View><Text style={{flex:1,marginLeft:10,fontSize:16,color:colors.text}}>Replay {label} tour</Text></TouchableOpacity>)}
      </SettingsSection>
      {notice && <SetlistDialog title={notice.title} description={notice.description} confirmLabel="OK" hideCancel onCancel={()=>setNotice(null)} onConfirm={()=>setNotice(null)}>{null}</SetlistDialog>}
    </ScrollView>
  );
};

export default SettingsScreen;