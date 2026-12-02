import type { TextInputInstance } from "react-native";

import React, {
  useEffect,
  useRef,
} from "react";

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

interface LibrarySearchBarProps {
  visible: boolean;
  value: string;

  onChangeText: (
    value: string
  ) => void;

  resultCount?: number;
}

const LibrarySearchBar = ({
  visible,
  value,
  onChangeText,
  resultCount,
}: LibrarySearchBarProps) => {
  const { colors } = useAppTheme();

  const inputRef =
    useRef<TextInputInstance>(null);

  useEffect(() => {
    if (!visible) return;

    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 100);

    return () => clearTimeout(timer);
  }, [visible]);

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.searchField,
          {
            backgroundColor:
              colors.surfaceSecondary,
          },
        ]}
      >
        <Ionicons
          name="search-outline"
          size={20}
          color={colors.secondaryText}
        />

        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder="Search library..."
          placeholderTextColor={
            colors.tertiaryText
          }
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          autoCorrect={false}
          returnKeyType="search"
          style={[
            styles.input,
            {
              color: colors.text,
            },
          ]}
        />

        {value.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              onChangeText("");
              inputRef.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={styles.clearButton}
          >
            <Ionicons
              name="close-circle"
              size={20}
              color={colors.tertiaryText}
            />
          </TouchableOpacity>
        )}
      </View>

      {value.trim().length > 0 &&
        resultCount !== undefined && (
          <Text
            style={[
              styles.resultCount,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {resultCount}{" "}
            {resultCount === 1
              ? "score"
              : "scores"}{" "}
            found
          </Text>
        )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
  },

  searchField: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
  },

  input: {
    flex: 1,
    marginLeft: 8,
    fontSize: 16,
    paddingVertical: 0,
  },

  clearButton: {
    padding: 4,
  },

  resultCount: {
    marginTop: 8,
    fontSize: 13,
  },
});

export default LibrarySearchBar;
