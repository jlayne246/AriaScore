import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, AppState, Alert, DeviceEventEmitter, Linking, StyleSheet, Text, View, Platform, ToastAndroid } from 'react-native';

// Imports the navigation capabilitiies
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  Theme,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { SafeAreaProvider } from 'react-native-safe-area-context';

import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useShareIntent } from "expo-share-intent";

// Imports the different screens
import LibraryScreen from './screens/LibraryScreen';
import ReaderScreen from './screens/ReaderScreen';
import DashboardScreen from './screens/DashboardScreen';
import SetlistsScreen from './screens/SetlistsScreen';
import SetlistDetailScreen from './screens/SetlistDetailScreen';
import SettingsScreen from './screens/SettingsScreen';
import SetlistSettingsScreen from './screens/setlists/SetlistSettingsScreen';
import MusicSettingsScreen from './screens/music/MusicSettingsScreen';
import MetadataScreen from './screens/MetadataScreen';
import AboutScreen from './screens/AboutScreen';
import BackupsScreen from './screens/BackupsScreen';
import OpenSourceLicensesScreen from './screens/LicensesScreen';
import FaceGestureDebugScreen from './screens/debug/face-gestures';

import DevToolsButton from "./components/DevToolsButton";
import TestComponent from "./components/TestTailwind";

import { MenuProvider } from 'react-native-popup-menu';

import { RootStackParamList } from './types';
import { useEffect, useState, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Onboarding, { ONBOARDING_KEY, REPLAY_ONBOARDING, markOnboardingComplete } from './components/Onboarding';
import { runAutomaticSync, subscribeAutomaticSyncRequest } from "./src/services/cloud/drive/liveLibrary";
import { subscribeInboxImports } from "./src/services/cloud/cloudActivity";
import { initDB, getDatabase } from './utils/database';
import { importPdfFromUri, UploadLocalPDF } from './utils/fileUtils';
import { importPdfNative } from "./native/AriaScorePdfImport";

import AppAlertHost from "./components/AppAlertHost";
import ThemeProvider from "./utils/theme/ThemeProvider";
import { useAppTheme } from "./utils/theme/useAppTheme";
import * as SystemUI from "expo-system-ui";
import { useStartupUpdateGate } from "./utils/updates/useStartupUpdateGate";

import {
  PortalProvider,
  PortalHost,
} from "@gorhom/portal";

import "./global.css";

const Stack = createNativeStackNavigator<RootStackParamList>();

import { createNavigationContainerRef } from "@react-navigation/native";
import FaceGestureCalibrationScreen from './screens/FaceGestureCalibrationScreen';
import AnnotationTestScreen from './screens/debug/AnnotationsTestScreen';

export const navigationRef =
  createNavigationContainerRef<RootStackParamList>();

function AppContent(){
    // The __DEV__ constant is true when in development mode
    // const showDevTools = __DEV__;
    const showDevTools = false;

    const {
      colors,
      isDark,
      themeReady,
    } = useAppTheme();


    const navigationTheme = useMemo<Theme>(() => {
      const baseTheme = isDark
        ? DarkTheme
        : DefaultTheme;

      return {
        ...baseTheme,

        dark: isDark,

        colors: {
          ...baseTheme.colors,

          primary: colors.accent,
          background: colors.background,
          card: colors.elevated,
          text: colors.text,
          border: colors.border,
          notification: colors.danger,
        },
      };
    }, [colors, isDark]);


    const [dbReady, setDbReady] = useState(false);
    useEffect(()=>subscribeInboxImports(count=>{if(Platform.OS==="android"&&AppState.currentState==="active")ToastAndroid.show(`${count} Inbox PDF${count===1?"":"s"} processed`,ToastAndroid.SHORT);}),[]);
    const [showOnboarding, setShowOnboarding] = useState(false);
    const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent();
    const startupUpdate = useStartupUpdateGate(!!hasShareIntent);
    useEffect(()=>{
      if(!dbReady)return;
      let alive=true;
      const safe=()=>alive&&AppState.currentState==="active"&&navigationRef.isReady()&&["Dashboard","Library","Setlists","SetlistDetail","Settings"].includes(navigationRef.getCurrentRoute()?.name??"");
      let eligible=false;
      let followUp:ReturnType<typeof setTimeout>|undefined;
      const tick=()=>{
        eligible=safe();
        if(!eligible)return;
        void runAutomaticSync(safe).then(more=>{
          if(more&&safe()&&!followUp)followUp=setTimeout(()=>{followUp=undefined;tick();},2000);
        }).catch(()=>{});
      };
      const onNavigation=()=>{const next=safe();if(next&&!eligible)tick();else eligible=next;};
      const timer=setInterval(tick,60000);
      const first=setTimeout(tick,5000);
      const offNavigation=navigationRef.addListener("state",onNavigation);
      const offRequest=subscribeAutomaticSyncRequest(tick);
      const listener=AppState.addEventListener("change",state=>{if(state==="active")tick();else eligible=false;});
      return()=>{alive=false;clearInterval(timer);clearTimeout(first);if(followUp)clearTimeout(followUp);listener.remove();offNavigation();offRequest();};
    },[dbReady]);

    console.log("Share intent state:", {
        hasShareIntent,
        shareIntent,
    });

    useEffect(() => {
      if (!startupUpdate.ready) return;
      const start = async () => {
        try {
          await initDB();
          try {
            const saved = await AsyncStorage.getItem(ONBOARDING_KEY);
            if (!saved) {
              const db = await getDatabase();
              const existing = await db.getFirstAsync<{ count: number }>("SELECT (SELECT COUNT(*) FROM music) + (SELECT COUNT(*) FROM setlists) + (SELECT COUNT(*) FROM reader_settings) AS count");
              if (existing?.count) await markOnboardingComplete();
              else setShowOnboarding(true);
            }
          } catch (error) {
            console.warn("Onboarding state unavailable", error);
          }
          setDbReady(true);
        } catch (error) {
          console.error("Database startup failed:", error);
        }
      };

      start();
    }, [startupUpdate.ready]);

    useEffect(() => {
      const subscription = DeviceEventEmitter.addListener(REPLAY_ONBOARDING, () => setShowOnboarding(true));
      return () => subscription.remove();
    }, []);

    const onboardingImportBusy = useRef(false);
    const [onboardingHandoff, setOnboardingHandoff] = useState(false);
    useEffect(() => {
      const subscription = DeviceEventEmitter.addListener("ariascore.onboardingMetadataReady", (key: string) => {
        if (navigationRef.getCurrentRoute()?.key !== key) return;
        setShowOnboarding(false);
        setOnboardingHandoff(false);
        void markOnboardingComplete().catch(console.warn);
      });
      return () => subscription.remove();
    }, []);
    const finishOnboarding = async (importScore: boolean) => {
      if (onboardingImportBusy.current) return;
      if (!importScore) {
        setShowOnboarding(false);
        void markOnboardingComplete().catch(console.warn);
        return;
      }
      if (!navigationRef.isReady()) return;
      onboardingImportBusy.current = true;
      try {
        const score = await UploadLocalPDF();
        if (!score) return;
        setOnboardingHandoff(true);
        navigationRef.navigate("Metadata", { ...{ mode: "add", pdfUri: score.uri, originalFilename: score.originalFilename, initialTitle: score.originalFilename.split("/").pop()?.replace(/\.pdf$/i, "") || "Untitled" }, fromOnboarding: true });
      } catch (error) {
        setOnboardingHandoff(false);
        Alert.alert("Import Score", error instanceof Error ? error.message : "Unable to import the selected PDF.");
      } finally {
        onboardingImportBusy.current = false;
      }
    };

    useEffect(() => {
      const handleSharedPdf = async () => {
        if (!dbReady || !hasShareIntent) return;

        const file = shareIntent?.files?.[0];

        if (!file || file.mimeType !== "application/pdf") return;
        setShowOnboarding(false);
        void markOnboardingComplete().catch(console.warn);

        console.log("Share file object:", JSON.stringify(file, null, 2));

        const originalFilename =
          file.fileName ||
          // file.filename ||
          // file.name ||
          file.path?.split("/").pop() ||
          "Imported PDF.pdf";

        const imported = await importPdfFromUri(
          file.path,
          originalFilename
        );

        console.log("Incoming URL:", imported.originalFilename, imported.uri);

        resetShareIntent();

        console.log("Navigating with:", {
          uri: imported.uri,
          originalFilename: imported.originalFilename,
        });

        if (navigationRef.isReady()) {
          navigationRef.navigate("Library", {
            pendingImport: {
              uri: imported.uri,
              originalFilename: imported.originalFilename,
            },
          });
          // Later: navigate to metadata import screen
        }
      };

      handleSharedPdf();
    }, [dbReady, hasShareIntent, shareIntent]);

    const getTitleFromIncomingUri = (url: string) => {
      const lastPart = decodeURIComponent(url.split("/").pop() ?? "");

      if (!lastPart || lastPart.startsWith("msf:")) {
        return "Imported PDF";
      }

      return lastPart.replace(/\.pdf$/i, "");
    };

    useEffect(() => {
      if (!dbReady) return;

      const handleUrl = async (url: string) => {
        console.log("Incoming URL:", url);

        const originalFilename = getTitleFromIncomingUri(url) + ".pdf";

        // const imported = await importPdfFromUri(
        //   url,
        //   originalFilename
        // );

        const imported = await importPdfNative(url);
        setShowOnboarding(false);
        void markOnboardingComplete().catch(console.warn);

        console.log("Open-with imported:", imported);

        if (navigationRef.isReady()) {
          navigationRef.navigate("Library", {
            pendingImport: {
              uri: imported.uri,
              originalFilename: imported.originalFilename,
            },
          });
        }
      };

      Linking.getInitialURL().then((url) => {
        if (url) handleUrl(url);
      });

      const subscription = Linking.addEventListener("url", ({ url }) => {
        handleUrl(url);
      });

      return () => subscription.remove();
    }, [dbReady]);

    useEffect(() => {
      if (!themeReady) return;

      void SystemUI
        .setBackgroundColorAsync(colors.background)
        .catch(error => {
          console.error(
            "Unable to set root background:",
            error
          );
        });
    }, [colors.background, themeReady]);

   if (!startupUpdate.ready || !dbReady || !themeReady) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <StatusBar
          style={isDark ? "light" : "dark"}
        />

        <ActivityIndicator
          color={colors.accent}
        />
        {!startupUpdate.ready && <Text accessibilityLiveRegion="polite" style={{color:colors.secondaryText,marginTop:12}}>{startupUpdate.message}</Text>}
      </View>
    );
  }

    console.log(showDevTools)

    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <View
            style={{
              flex: 1,
              backgroundColor: colors.background,
              width: "100%",
            }}
          >
            <StatusBar
              style={isDark ? "light" : "dark"}
            />

            <PortalProvider>
              <MenuProvider>
                <NavigationContainer ref={navigationRef} theme={navigationTheme}>
                  <Stack.Navigator
                    initialRouteName="Dashboard"
                    screenOptions={{
                      contentStyle: {
                        backgroundColor: colors.background,
                      },
                      headerStyle: {
                        backgroundColor: colors.background,
                      },
                      headerTintColor: colors.accent,
                      headerTitleStyle: {
                        color: colors.text,
                      },
                    }}
                  >
                    <Stack.Screen name="Dashboard" component={DashboardScreen} />
                    <Stack.Screen name="Library" component={LibraryScreen} />
                    <Stack.Screen
                      name="Reader"
                      component={ReaderScreen}
                      initialParams={{ uri: '' }}
                      options={{
                        headerShown: false,
                      }}
                    />
                    <Stack.Screen
                      name="Setlists"
                      component={SetlistsScreen}
                      options={{
                        headerShown: false,
                      }}
                    />
                    <Stack.Screen
                      name="SetlistDetail"
                      component={SetlistDetailScreen}
                      options={{
                        headerShown: false,
                      }}
                    />
                    <Stack.Screen name="Settings" component={SettingsScreen} />
                    <Stack.Screen name="About" component={AboutScreen} />
                    <Stack.Screen name="Backups" component={BackupsScreen} />
                    <Stack.Screen
                      name="SetlistSettings"
                      component={SetlistSettingsScreen}
                    />
                    <Stack.Screen
                      name="MusicSettings"
                      component={MusicSettingsScreen}
                    />
                    <Stack.Screen
                      name="Metadata"
                      component={MetadataScreen}
                      options={({ route }) => route.params?.fromOnboarding ? { animation: "none" } : {}}
                    />
                    <Stack.Screen
                      name="OpenSourceLicenses"
                      component={OpenSourceLicensesScreen}
                      options={{ title: "Open Source Licences" }}
                    />

                    <Stack.Screen
                      name="FaceGestureCalibration"
                      component={FaceGestureCalibrationScreen}
                      options={{
                        title: "Facial Gesture Calibration",
                      }}
                    />

                    {/* DEBUG SCREENS */}
                    <Stack.Screen
                      name="FaceGestureDebug"
                      component={FaceGestureDebugScreen}
                      options={{
                        title: "Face Gesture Debug",
                      }}
                    />

                    <Stack.Screen
                      name="AnnotationTest"
                      component={AnnotationTestScreen}
                      options={{
                        title: "Annotation Test",
                      }}
                    />
                  </Stack.Navigator>
                </NavigationContainer>
              </MenuProvider>

              <PortalHost name="symbol-drag-overlay" />
            </PortalProvider>
            

            {showOnboarding && <Onboarding onFinish={finishOnboarding} />}
            {onboardingHandoff && <View style={{position:"absolute",top:0,bottom:0,left:0,right:0,zIndex:2000,elevation:2000,backgroundColor:colors.background,alignItems:"center",justifyContent:"center",gap:12}}><ActivityIndicator size="large" color={colors.accent}/><Text style={{color:colors.text}}>Opening score…</Text></View>}
            {showDevTools && <DevToolsButton />}
            <AppAlertHost />
          </View>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );  
  }

  export default function App() {
    return (
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    );
  }

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
});
