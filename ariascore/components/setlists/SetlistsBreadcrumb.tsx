import type { ScrollViewInstance } from "react-native";

import React, {
  useEffect,
  useRef,
} from "react";

import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import type {
  SetlistFolderBreadcrumb,
} from "../../utils/setlists/types";

interface SetlistsBreadcrumbProps {
  breadcrumbs: SetlistFolderBreadcrumb[];

  onRootPress: () => void;

  onFolderPress: (
    folderId: number
  ) => void;
}

export default function SetlistsBreadcrumb({
  breadcrumbs,
  onRootPress,
  onFolderPress,
}: SetlistsBreadcrumbProps) {

  const { colors } = useAppTheme();

  const scrollRef =
    useRef<ScrollViewInstance>(null);

  useEffect(() => {

    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({
        animated: false,
      });
    }, 50);

    return () => clearTimeout(timer);

  }, [breadcrumbs]);

  if (breadcrumbs.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <TouchableOpacity
          onPress={onRootPress}
          activeOpacity={0.7}
          style={styles.root}
          accessibilityRole="button"
          accessibilityLabel="Return to Setlists"
        >
          <Ionicons
            name="home-outline"
            size={16}
            color={colors.accent}
          />

          <Text
            style={[
              styles.label,
              {
                color: colors.accent,
              },
            ]}
          >
            Setlists
          </Text>
        </TouchableOpacity>

        {breadcrumbs.map((folder, index) => {

          const isCurrent =
            index === breadcrumbs.length - 1;

          return (
            <React.Fragment key={folder.id}>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={colors.tertiaryText}
              />

              {isCurrent ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    styles.current,
                    {
                      color: colors.secondaryText,
                    },
                  ]}
                >
                  {folder.name}
                </Text>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={
                    `Open ${folder.name}`
                  }
                  onPress={() =>
                    onFolderPress(folder.id)
                  }
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.label,
                      {
                        color: colors.accent,
                      },
                    ]}
                  >
                    {folder.name}
                  </Text>
                </TouchableOpacity>
              )}
            </React.Fragment>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 4,
  },

  content: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  root: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  label: {
    fontSize: 14,
    maxWidth: 220,
  },

  current: {
    fontWeight: "500",
  },
});
