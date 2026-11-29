
import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  Animated,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

interface LibraryAlphabetIndexProps {
  visible: boolean;

  availableLetters: string[];

  direction?: "asc" | "desc";

  onSelectLetter: (
    letter: string
  ) => void;
}

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const LibraryAlphabetIndex = ({
  visible,
  availableLetters,
  direction = "asc",
  onSelectLetter,
}: LibraryAlphabetIndexProps) => {
  const { colors } = useAppTheme();

  const { height } =
    useWindowDimensions();

  const [expanded, setExpanded] =
    useState(false);

  const [indicatorLetter, setIndicatorLetter] =
    useState("");

  const fadeAnim =
    useRef(new Animated.Value(0)).current;

  const animationRef =
    useRef<Animated.CompositeAnimation | null>(
      null
    );

  const available =
    new Set(availableLetters);

  const letters =
    direction === "desc"
      ? [...ALPHABET].reverse()
      : [...ALPHABET];

  if (available.has("#")) {
    letters.push("#");
  }

  const letterHeight = Math.min(
    20,
    Math.max(
      12,
      (height - 250) / letters.length
    )
  );

  useEffect(() => {
    if (!visible) {
      setExpanded(false);
      setIndicatorLetter("");
      animationRef.current?.stop();
      fadeAnim.setValue(0);
    }
  }, [visible, fadeAnim]);

  useEffect(() => {
    return () => {
      animationRef.current?.stop();
    };
  }, []);

  const flashLetter = (
    letter: string
  ) => {
    animationRef.current?.stop();

    fadeAnim.setValue(0);
    setIndicatorLetter(letter);

    const animation = Animated.sequence([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),

      Animated.delay(500),

      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]);

    animationRef.current = animation;

    animation.start(({ finished }) => {
      if (finished) {
        setIndicatorLetter("");
      }
    });
  };

  const handleSelectLetter = (
    letter: string
  ) => {
    if (!available.has(letter)) return;

    onSelectLetter(letter);

    flashLetter(letter);
    setExpanded(false);
  };

  if (
    !visible ||
    availableLetters.length === 0
  ) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
    >
      {expanded && (
        <TouchableOpacity
          activeOpacity={1}
          accessibilityLabel="Close alphabetical index"
          onPress={() => setExpanded(false)}
          style={StyleSheet.absoluteFill}
        />
      )}

      {expanded ? (
        <View
          style={[
            styles.indexContainer,
            {
              backgroundColor:
                colors.elevated,
              borderColor:
                colors.border,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() =>
              setExpanded(false)
            }
            accessibilityLabel="Close alphabetical index"
            style={styles.closeButton}
          >
            <Ionicons
              name="close"
              size={18}
              color={colors.secondaryText}
            />
          </TouchableOpacity>

          {letters.map(letter => {
            const enabled =
              available.has(letter);

            return (
              <TouchableOpacity
                key={letter}
                disabled={!enabled}
                accessibilityRole="button"
                accessibilityLabel={
                  `Jump to ${letter}`
                }
                accessibilityState={{
                  disabled: !enabled,
                }}
                onPress={() =>
                  handleSelectLetter(letter)
                }
                style={[
                  styles.letterButton,
                  {
                    height: letterHeight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.letterText,
                    {
                      color: enabled
                        ? colors.accent
                        : colors.disabledText,
                    },
                  ]}
                >
                  {letter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Show alphabetical index"
          onPress={() =>
            setExpanded(true)
          }
          style={[
            styles.trigger,
            {
              backgroundColor:
                colors.elevated,
              borderColor:
                colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.triggerText,
              {
                color: colors.text,
              },
            ]}
          >
            {direction === "asc"
              ? "A–Z"
              : "Z–A"}
          </Text>
        </TouchableOpacity>
      )}

      {indicatorLetter !== "" && (
        <View
          pointerEvents="none"
          style={styles.indicatorWrapper}
        >
          <Animated.View
            style={[
              styles.indicator,
              {
                opacity: fadeAnim,
                backgroundColor:
                  colors.toastBackground,
              },
            ]}
          >
            <Text
              style={[
                styles.indicatorText,
                {
                  color:
                    colors.toastText,
                },
              ]}
            >
              {indicatorLetter}
            </Text>
          </Animated.View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  trigger: {
    position: "absolute",
    right: 16,
    bottom: 20,
    minWidth: 48,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth:
      StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },

  triggerText: {
    fontSize: 13,
    fontWeight: "600",
  },

  indexContainer: {
    position: "absolute",
    right: 8,
    top: 0,
    bottom: 0,
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 16,
    borderWidth:
      StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    paddingVertical: 4,
    marginVertical: "auto",
    elevation: 5,
  },

  closeButton: {
    width: 30,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },

  letterButton: {
    width: 28,
    alignItems: "center",
    justifyContent: "center",
  },

  letterText: {
    fontSize: 11,
    fontWeight: "600",
  },

  indicatorWrapper: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },

  indicator: {
    minWidth: 76,
    minHeight: 76,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  indicatorText: {
    fontSize: 34,
    fontWeight: "700",
  },
});

export default LibraryAlphabetIndex;
