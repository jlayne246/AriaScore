
import React from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import type {
  LinkAnnotation,
} from "../../../src/services/annotations/types";

interface Props {
  links: LinkAnnotation[];

  onSelect: (
    link: LinkAnnotation
  ) => void;
}

export default function LinkManagementMenu({
  links,
  onSelect,
}: Props) {
  const { colors } = useAppTheme();

  if (!links.length) {
    return (
      <View style={styles.empty}>
        <Ionicons
          name="link-outline"
          size={34}
          color={
            colors.tertiaryText
          }
        />

        <Text
          style={[
            styles.emptyTitle,
            {
              color: colors.text,
            },
          ]}
        >
          No links
        </Text>

        <Text
          style={[
            styles.emptyDescription,
            {
              color:
                colors.secondaryText,
            },
          ]}
        >
          Links created in this score
          will appear here.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {links.map((link, index) => (
        <React.Fragment key={link.id}>
          {index > 0 && (
            <View
              style={[
                styles.divider,
                {
                  backgroundColor:
                    colors.separator,
                },
              ]}
            />
          )}

          <Pressable
            accessibilityRole="button"

            accessibilityLabel={
              `Link from page ${
                link.pageIndex + 1
              } to page ${
                link.targetPageIndex + 1
              }`
            }

            onPress={() =>
              onSelect(link)
            }

            style={styles.row}
          >
            <View
              style={[
                styles.iconContainer,

                {
                  backgroundColor:
                    colors.selectedBackground,
                },
              ]}
            >
              <Ionicons
                name="link-outline"
                size={22}
                color={colors.accent}
              />
            </View>

            <View style={styles.details}>
              <View style={styles.route}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: colors.text,
                    },
                  ]}
                >
                  Page {link.pageIndex + 1}
                </Text>

                <Ionicons
                  name="arrow-forward"
                  size={15}
                  color={
                    colors.secondaryText
                  }
                />

                <Text
                  style={[
                    styles.title,
                    {
                      color: colors.text,
                    },
                  ]}
                >
                  {link.targetPageIndex + 1}
                </Text>
              </View>

              <Text
                style={[
                  styles.description,
                  {
                    color:
                      colors.secondaryText,
                  },
                ]}
              >
                {link.appearance === "hotspot"
                  ? "Transparent hotspot"
                  : "Visible marker"}
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={17}
              color={
                colors.secondaryText
              }
            />
          </Pressable>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 10,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",

    gap: 10,

    minHeight: 60,

    padding: 8,

    borderRadius: 8,
  },

  iconContainer: {
    width: 38,
    height: 38,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",
  },

  details: {
    flex: 1,
    gap: 4,
  },

  route: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  title: {
    fontSize: 14,
    fontWeight: "600",
  },

  description: {
    fontSize: 12,
  },

  divider: {
    height: StyleSheet.hairlineWidth,

    marginHorizontal: 8,
  },

  empty: {
    padding: 24,
    gap: 8,

    alignItems: "center",
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
  },

  emptyDescription: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
});
