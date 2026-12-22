import { AppAlert } from "../utils/appAlert";
import * as Updates from "expo-updates";
import { getCloudOperation, subscribeCloudChanges, subscribeCloudOperation } from "../src/services/cloud/drive/liveLibrary";

import React, {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  } from "react-native";

import {
  useFocusEffect,
  useNavigation,
} from "@react-navigation/native";

import type {
  NativeStackNavigationProp,
} from "@react-navigation/native-stack";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { Ionicons } from "@expo/vector-icons";

import type {
  RootStackParamList,
  MusicItemWithAllData,
} from "../types";

import {
  useAppTheme,
} from "../utils/theme/useAppTheme";

import {
  UploadLocalPDF,
} from "../utils/fileUtils";

// Dashboard components

import DashboardHeader from
  "../components/dashboard/DashboardHeader";

import type {
  DashboardMenuAction,
} from "../components/dashboard/DashboardMenu";

import DashboardQuickActions from
  "../components/dashboard/DashboardQuickActions";

import DashboardContinueReading from
  "../components/dashboard/DashboardContinueReading";

import {
  DashboardScoreThumbnail,
} from "../components/dashboard/DashboardScoreCard";

import DashboardScoreSection from
  "../components/dashboard/DashboardScoreSection";

import DashboardSetlistSection from
  "../components/dashboard/DashboardSetlistSection";

import DashboardEmptyState from
  "../components/dashboard/DashboardEmptyState";

// Dashboard data

import {
  createEmptyDashboardData,
  getDashboardData,
} from "../utils/dashboard/queries";

import type {
  DashboardData,
  DashboardReadingPosition,
  DashboardSetlist,
} from "../utils/dashboard/queries";

type NavigationProp =
  NativeStackNavigationProp<
    RootStackParamList
  >;

type LoadMode =
  | "focus"
  | "refresh";

const DashboardScreen = () => {
  const { colors } = useAppTheme();
  const updateState = Updates.useUpdates();
  const updateReady = Updates.isEnabled && !__DEV__ && updateState.isUpdatePending;
  const restartForUpdate = async () => {
    if (getCloudOperation() !== "idle") {
      AppAlert.alert("Cloud sync in progress", "Wait until cloud synchronisation finishes before restarting.");
      return;
    }
    try { await Updates.reloadAsync(); }
    catch { AppAlert.alert("Update ready", "Close and reopen AriaScore to apply the update."); }
  };

  const navigation =
    useNavigation<NavigationProp>();

  const insets =
    useSafeAreaInsets();

  // -----------------------------
  // State
  // -----------------------------

  const [dashboardData, setDashboardData] =
    useState<DashboardData>(
      createEmptyDashboardData
    );

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [importing, setImporting] =
    useState(false);

  const [loadError, setLoadError] =
    useState<string | null>(null);

  const hasLoadedRef =
    useRef(false);

  const importingRef =
    useRef(false);

  const navigationPendingRef =
    useRef(false);

  const loadRequestRef =
    useRef(0);

  // -----------------------------
  // Native navigation header
  // -----------------------------

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  // -----------------------------
  // Dashboard loading
  // -----------------------------

  const loadDashboard = useCallback(
    async (
      mode: LoadMode = "focus"
    ) => {
      const requestId =
        ++loadRequestRef.current;

      if (!hasLoadedRef.current) {
        setLoading(true);
      }

      setRefreshing(
        mode === "refresh"
      );

      setLoadError(null);

      try {
        const data =
          await getDashboardData();

        // Ignore obsolete requests,
        // including requests completed
        // after leaving the Dashboard.
        if (
          requestId !==
          loadRequestRef.current
        ) {
          return;
        }

        setDashboardData(data);

        hasLoadedRef.current = true;
      } catch (error) {
        if (
          requestId !==
          loadRequestRef.current
        ) {
          return;
        }

        console.error(
          "Failed to load dashboard:",
          error
        );

        setLoadError(
          "Unable to load your dashboard."
        );
      } finally {
        if (
          requestId ===
          loadRequestRef.current
        ) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  // Refresh on every screen focus.
  // This includes returning from
  // Reader, Metadata and Setlists.

  useFocusEffect(
    useCallback(() => {
      navigationPendingRef.current =
        false;

      void loadDashboard("focus");
      let previous = getCloudOperation();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const reload = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => { void loadDashboard("focus"); }, 150);
      };
      const offChanges = subscribeCloudChanges(() => {
        // Catalogue updates can arrive after returning to the Dashboard.
        // Let a running transfer finish before taking another snapshot.
        if (getCloudOperation() === "idle") reload();
      });
      const offOperation = subscribeCloudOperation(next => {
        if (previous !== "idle" && next === "idle") reload();
        previous = next;
      });

      return () => {
        if (timer) clearTimeout(timer);
        offChanges();
        offOperation();
        // Invalidate any in-flight query.
        loadRequestRef.current += 1;
      };
    }, [loadDashboard])
  );

  const handleRefresh = useCallback(
    () => {
      void loadDashboard("refresh");
    },
    [loadDashboard]
  );

  // -----------------------------
  // Import score
  // -----------------------------

  const handleImport = useCallback(
    async () => {
      if (importingRef.current) {
        return;
      }

      importingRef.current = true;
      setImporting(true);

      try {
        const file =
          await UploadLocalPDF();

        if (!file) {
          return;
        }

        const rawTitle =
          file.originalFilename
            .split("/")
            .pop() ||
          "Untitled";

        const title =
          rawTitle.replace(
            /\.pdf$/i,
            ""
          );

        navigation.navigate(
          "Metadata",
          {
            mode: "add",
            pdfUri: file.uri,
            initialTitle: title,
            originalFilename:
              file.originalFilename,
          }
        );
      } catch (error) {
        console.error(
          "Failed to import score:",
          error
        );

        AppAlert.alert(
          "Import Failed",
          "Unable to import the selected PDF. Please try again."
        );
      } finally {
        importingRef.current = false;
        setImporting(false);
      }
    },
    [navigation]
  );

  // -----------------------------
  // Primary navigation
  // -----------------------------

  const handleOpenLibrary =
    useCallback(() => {
      navigation.navigate(
        "Library",
        {}
      );
    }, [navigation]);

  const handleOpenSetlists =
    useCallback(() => {
      navigation.navigate(
        "Setlists"
      );
    }, [navigation]);

  const handleViewFavourites =
    useCallback(() => {
      navigation.navigate(
        "Library",
        {
          initialFilter:
            "favourites",
        }
      );
    }, [navigation]);

  const handleViewRecentlyOpened =
    useCallback(() => {
      navigation.navigate(
        "Library",
        {
          initialFilter: "recent",
        }
      );
    }, [navigation]);

  // -----------------------------
  // Open score
  // -----------------------------

  const openPDF = useCallback(
    (
      item: MusicItemWithAllData
    ) => {
      if (item.id != null && !item.uri) {
        AppAlert.alert("Download required", "Download this score in the Library first.");
        return;
      }
      if (
        item.id == null ||
        !item.uri ||
        navigationPendingRef.current
      ) {
        return;
      }

      navigationPendingRef.current =
        true;

      try {
        navigation.navigate(
          "Reader",
          {
            uri: item.uri,
            musicId: item.id,
            origin: "library",
          }
        );
      } catch (error) {
        navigationPendingRef.current =
          false;

        console.error(
          "Failed to open score:",
          error
        );

        AppAlert.alert(
          "Unable to Open Score",
          "Please try opening the score again."
        );
      }
    },
    [navigation]
  );

  // -----------------------------
  // Continue reading
  // -----------------------------

  const handleContinueReading =
    useCallback(
      (
        position:
          DashboardReadingPosition
      ) => {
        const {
          item,
          currentPage,
          hasSavedPosition,
        } = position;

        if (item.id != null && !item.uri) {
          AppAlert.alert("Download required", "Download this score in the Library first.");
          return;
        }
        if (
          item.id == null ||
          !item.uri ||
          navigationPendingRef.current
        ) {
          return;
        }

        navigationPendingRef.current =
          true;

        try {
          navigation.navigate(
            "Reader",
            {
              uri: item.uri,
              musicId: item.id,
              origin: "library",

              startPage:
                hasSavedPosition
                  ? currentPage
                  : undefined,
            }
          );
        } catch (error) {
          navigationPendingRef.current =
            false;

          console.error(
            "Failed to resume score:",
            error
          );

          AppAlert.alert(
            "Unable to Resume Score",
            "Please try opening the score again."
          );
        }
      },
      [navigation]
    );

  // -----------------------------
  // Open setlist
  // -----------------------------

  const handleOpenSetlist =
    useCallback(
      (
        setlist: DashboardSetlist
      ) => {
        if (
          navigationPendingRef.current
        ) {
          return;
        }

        navigationPendingRef.current =
          true;

        try {
          navigation.navigate(
            "SetlistDetail",
            {
              setlistId: setlist.id,
            }
          );
        } catch (error) {
          navigationPendingRef.current =
            false;

          console.error(
            "Failed to open setlist:",
            error
          );

          AppAlert.alert(
            "Unable to Open Setlist",
            "Please try opening the setlist again."
          );
        }
      },
      [navigation]
    );

  // -----------------------------
  // Application menu
  // -----------------------------

  const handleMenuAction =
    useCallback(
      (
        action: DashboardMenuAction
      ) => {
        switch (action) {
          case "Settings":
            navigation.navigate(
              "Settings"
            );
            break;

          case "Backups":
            navigation.navigate(
              "Backups"
            );
            break;

          case "About":
            navigation.navigate(
              "About"
            );
            break;

          case "FaceGestureDebug":
            if (__DEV__) {
              navigation.navigate(
                "FaceGestureDebug"
              );
            }
            break;

          case "AnnotationTest":
            if (__DEV__) {
              navigation.navigate(
                "AnnotationTest"
              );
            }
            break;
        }
      },
      [navigation]
    );

  // -----------------------------
  // Derived state
  // -----------------------------

  const isInitialLoading =
    loading &&
    !hasLoadedRef.current;

  const isInitialError =
    loadError !== null &&
    !hasLoadedRef.current;

  const isEmpty =
    hasLoadedRef.current &&
    dashboardData.totalScores === 0;

  const continueReading =
    dashboardData.continueReading;

  // -----------------------------
  // Render
  // -----------------------------

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            colors.background,
        },
      ]}
    >
      <DashboardHeader
        onImport={handleImport}
        importing={importing}
        onSelectMenuAction={
          handleMenuAction
        }
      />

      {isInitialLoading ? (
        <View
          style={styles.loadingContainer}
        >
          <ActivityIndicator
            size="large"
            color={colors.accent}
          />

          <Text
            style={[
              styles.loadingText,
              {
                color:
                  colors.secondaryText,
              },
            ]}
          >
            Loading your music...
          </Text>
        </View>
      ) : isInitialError ? (
        <View
          style={styles.errorContainer}
        >
          <Ionicons
            name="alert-circle-outline"
            size={44}
            color={colors.danger}
          />

          <Text
            style={[
              styles.errorTitle,
              {
                color: colors.text,
              },
            ]}
          >
            Unable to Load Dashboard
          </Text>

          <Text
            style={[
              styles.errorText,
              {
                color:
                  colors.secondaryText,
              },
            ]}
          >
            Your library could not be loaded.
            Please try again.
          </Text>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={handleRefresh}
            accessibilityRole="button"

            style={[
              styles.retryButton,
              {
                backgroundColor:
                  colors.accent,
              },
            ]}
          >
            <Text
              style={[
                styles.retryButtonText,
                {
                  color:
                    colors.onAccent,
                },
              ]}
            >
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}

          showsVerticalScrollIndicator={
            false
          }

          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingLeft:
                Math.max(20, insets.left),

              paddingRight:
                Math.max(20, insets.right),

              paddingBottom:
                Math.max(
                  32,
                  insets.bottom + 16
                ),
            },
          ]}

          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}

              tintColor={colors.accent}
              colors={[colors.accent]}

              progressBackgroundColor={
                colors.elevated
              }
            />
          }
        >
          {updateReady && (
            <TouchableOpacity accessibilityRole="button" onPress={() => void restartForUpdate()} style={{flexDirection:"row",alignItems:"center",gap:10,padding:14,borderRadius:12,backgroundColor:colors.surfaceSecondary,marginBottom:12}}>
              <Ionicons name="cloud-download-outline" size={22} color={colors.accent}/>
              <View style={{flex:1}}><Text style={{color:colors.text,fontWeight:"600"}}>Update ready</Text><Text style={{color:colors.secondaryText}}>Restart to apply the downloaded update.</Text></View>
              <Ionicons name="refresh-outline" size={20} color={colors.accent}/>
            </TouchableOpacity>
          )}
          {/* Quick navigation */}

          <DashboardQuickActions
            totalScores={
              dashboardData.totalScores
            }

            totalSetlists={
              dashboardData.totalSetlists
            }

            onOpenLibrary={
              handleOpenLibrary
            }

            onOpenSetlists={
              handleOpenSetlists
            }
          />

          {/* Non-blocking refresh error */}

          {loadError !== null && (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor:
                    colors.dangerBackground,

                  borderColor:
                    colors.dangerBorder,
                },
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={22}
                color={colors.onDanger}
              />

              <Text
                style={[
                  styles.errorBannerText,
                  {
                    color:
                      colors.onDanger,
                  },
                ]}
              >
                Couldn't refresh the dashboard.
                Pull down to try again.
              </Text>
            </View>
          )}

          {isEmpty ? (
            <DashboardEmptyState
              onImport={handleImport}
              onOpenLibrary={
                handleOpenLibrary
              }
              importing={importing}
            />
          ) : (
            <>
              {/* Continue Reading */}

              <DashboardContinueReading
                position={continueReading}

                onOpen={
                  handleContinueReading
                }

                thumbnail={
                  continueReading ? (
                    <DashboardScoreThumbnail
                      uri={
                        continueReading
                          .item.uri
                      }
                      width={80}
                      height={112}
                    />
                  ) : undefined
                }
              />

              {/* Favourites */}

              <DashboardScoreSection
                title="Favourites"

                items={
                  dashboardData.favourites
                }

                onOpenScore={openPDF}

                onViewAll={
                  handleViewFavourites
                }

                emptyMessage={
                  "Mark scores as favourites to access them here."
                }
              />

              {/* Recently Opened */}

              <DashboardScoreSection
                title="Recently Opened"

                items={
                  dashboardData.recentlyOpened
                }

                onOpenScore={openPDF}

                onViewAll={
                  handleViewRecentlyOpened
                }

                showFavouriteIndicator

                emptyMessage={
                  "Your recently opened scores will appear here."
                }
              />
            </>
          )}

          {/* Setlists */}

          {(!isEmpty ||
            dashboardData.totalSetlists > 0) && (
            <DashboardSetlistSection
              setlists={
                dashboardData.setlists
              }

              onOpenSetlist={
                handleOpenSetlist
              }

              onViewAll={
                handleOpenSetlists
              }
            />
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  scrollView: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    paddingTop: 16,
    gap: 28,
  },

  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },

  loadingText: {
    fontSize: 15,
  },

  errorContainer: {
    flex: 1,

    alignItems: "center",
    justifyContent: "center",

    padding: 32,
    gap: 16,
  },

  errorTitle: {
    fontSize: 20,
    fontWeight: "600",
    textAlign: "center",
  },

  errorText: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    maxWidth: 340,
  },

  retryButton: {
    minHeight: 44,

    alignItems: "center",
    justifyContent: "center",

    paddingHorizontal: 24,
    paddingVertical: 12,

    borderRadius: 10,
  },

  retryButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",

    padding: 14,
    gap: 12,

    borderRadius: 10,
    borderWidth:
      StyleSheet.hairlineWidth,
  },

  errorBannerText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
});

export default DashboardScreen;
