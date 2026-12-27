
import React from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import {
  Ionicons,
  MaterialCommunityIcons,
} from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../../utils/theme/useAppTheme";

import type {
  AnnotationIcon,
} from "./constants";

interface Props {
  title: string;
  subtitle?: string;

  icon?: AnnotationIcon;

  backLabel?: string;
  onBack?: () => void;

  confirmLabel?: string;
  confirmDisabled?: boolean;
  onConfirm?: () => void;
  onClose?: () => void;
  onAdd?: () => void;
}

export default function AnnotationMenuHeader({
  title,
  subtitle,

  icon = "pencil-outline",

  backLabel = "Back",
  onBack,

  confirmLabel = "Confirm",
  confirmDisabled = false,
  onConfirm,
  onClose,
  onAdd,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          borderBottomColor:
            colors.separator,
        },
      ]}
    >
      {!!onBack && (
        <Pressable
          accessibilityRole="button"

          accessibilityLabel={
            backLabel
          }

          onPress={onBack}

          style={styles.backButton}
        >
          <Ionicons
            name="chevron-back"

            size={22}

            color={colors.accent}
          />
        </Pressable>
      )}

      <View style={styles.heading}>
        <Text numberOfLines={1} accessibilityRole="header" style={[styles.title,{color:colors.text}]}>
          {title}
        </Text>
        {!!subtitle && <Text numberOfLines={1} style={[styles.subtitle,{color:colors.secondaryText}]}>{subtitle}</Text>}
      </View>

      {onAdd ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Add layer" onPress={onAdd} style={styles.confirmButton}>
          <Ionicons name="add" size={25} color={colors.accent}/>
        </Pressable>
      ) : onConfirm ? (
        <Pressable
          accessibilityRole="button"

          accessibilityLabel={
            confirmLabel
          }

          accessibilityState={{
            disabled: confirmDisabled,
          }}

          disabled={confirmDisabled}

          onPress={onConfirm}

          style={styles.confirmButton}
        >
          <Ionicons
            name="checkmark"

            size={25}

            color={
              confirmDisabled
                ? colors.disabledText
                : colors.accent
            }
          />
        </Pressable>
      ) : onClose ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Close annotation tools" onPress={onClose} style={styles.confirmButton}>
          <Ionicons name="close" size={25} color={colors.accent}/>
        </Pressable>
      ) : (
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons
            name={icon}

            size={21}

            color={colors.accent}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 54,

    paddingHorizontal: 14,
    paddingVertical: 6,

    flexDirection: "row",

    alignItems: "center",

    gap: 10,

    borderBottomWidth:
      StyleSheet.hairlineWidth,
  },

  backButton: {
    width: 36,
    height: 40,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",

    marginLeft: -6,
  },

  confirmButton: {
    width: 44,
    height: 40,

    borderRadius: 8,

    alignItems: "center",
    justifyContent: "center",

    marginRight: -6,
  },

  iconContainer: {
    width: 44,
    height: 40,

    alignItems: "center",
    justifyContent: "center",

    marginRight: -6,
  },

  heading: {flex:1,minWidth:0,gap:2},
  subtitle: {fontSize:12,lineHeight:16,fontWeight:"400"},
  title: {

    fontSize: 18,
    fontWeight: "700",
  },
});
