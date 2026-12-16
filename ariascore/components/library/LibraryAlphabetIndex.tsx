import type { ViewInstance } from "react-native";

import React, {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  type GestureResponderEvent,
} from "react-native";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

interface LibraryAlphabetIndexProps {
  visible: boolean;
  availableLetters: string[];
  direction?: "asc" | "desc";
  onSelectLetter: (letter: string) => void;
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

  const [activeLetter, setActiveLetter] =
    useState<string | null>(null);

  const trackHeight = useRef(0);

  const gesture = useRef<{
    latestY: number;
    top: number | null;
    released: boolean;
  } | null>(null);

  const lastLetter =
    useRef<string | null>(null);

  const indicatorTimer = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);

  const trackRef = useRef<ViewInstance>(null);

  const available = new Set(availableLetters);

  const { height: windowHeight } =
    useWindowDimensions();

  const alphabetHeight = Math.min(
    700,
    windowHeight * 0.72
  );

  const letters =
    direction === "desc"
      ? [...ALPHABET].reverse()
      : [...ALPHABET];

  if (available.has("#")) {
    letters.unshift("#");
  }

  const clearIndicatorTimer = useCallback(() => {
    if (indicatorTimer.current) {
      clearTimeout(indicatorTimer.current);
      indicatorTimer.current = null;
    }
  }, []);

  const showTrack = visible && availableLetters.length > 0;
  const availableLettersKey = availableLetters.join("");

  useLayoutEffect(() => {
    setActiveLetter(null);
    return () => {
      clearIndicatorTimer();
      gesture.current = null;
      lastLetter.current = null;
    };
  }, [showTrack, direction, alphabetHeight, availableLettersKey, clearIndicatorTimer]);

  const selectLetter = (letter: string) => {
    if (!available.has(letter)) return;

    if (lastLetter.current === letter) {
      return;
    }

    lastLetter.current = letter;

    setActiveLetter(letter);
    onSelectLetter(letter);
  };

  const selectAtPosition = (y: number) => {
    if (trackHeight.current <= 0) return;

    const slotHeight = trackHeight.current / letters.length;
    const index = Math.max(
      0,
      Math.min(letters.length - 1, Math.floor(y / slotHeight))
    );

    const previousIndex = lastLetter.current === null
      ? -1
      : letters.indexOf(lastLetter.current);
    const margin = Math.min(3, slotHeight * 0.15);
    if (
      previousIndex >= 0 &&
      y >= previousIndex * slotHeight - margin &&
      y < (previousIndex + 1) * slotHeight + margin
    ) {
      return;
    }

    const letter = letters[index];
    if (letter) selectLetter(letter);
  };

  const finishGesture = () => {
    gesture.current = null;
    lastLetter.current = null;
    clearIndicatorTimer();

    indicatorTimer.current = setTimeout(() => {
      setActiveLetter(null);
      indicatorTimer.current = null;
    }, 350);
  };

  const handleGestureStart = (event: GestureResponderEvent) => {
    const track = trackRef.current;
    if (!track) return;

    clearIndicatorTimer();
    lastLetter.current = null;
    setActiveLetter(null);

    const { pageY } = event.nativeEvent;
    const current = {
      latestY: pageY,
      top: null as number | null,
      released: false,
    };
    gesture.current = current;

    // Measure the actual responder surface in the same coordinate space as pageY.
    track.measure((_x, _y, _width, height, _pageX, pageTop) => {
      if (gesture.current !== current) return;
      if (height <= 0 || !Number.isFinite(pageTop)) {
        finishGesture();
        return;
      }

      trackHeight.current = height;
      current.top = pageTop;
      selectAtPosition(current.latestY - pageTop);
      if (current.released) finishGesture();
    });
  };

  const handleGestureMove = (event: GestureResponderEvent) => {
    const current = gesture.current;
    if (!current || current.released) return;

    current.latestY = event.nativeEvent.pageY;
    if (current.top !== null) {
      selectAtPosition(current.latestY - current.top);
    }
  };

  const handleGestureRelease = (event: GestureResponderEvent) => {
    const current = gesture.current;
    if (!current) return;

    // Keep a quick tap alive until its measurement arrives.
    handleGestureMove(event);
    current.released = true;
    if (current.top !== null) finishGesture();
  };

  if (!showTrack) return null;

  return (
    <View
      pointerEvents="box-none"
      style={styles.overlay}
    >
      <View pointerEvents="box-none" style={styles.trackWrapper}>
        <View
          ref={trackRef}
          collapsable={false}
          style={[styles.track, { height: alphabetHeight }]}
          onStartShouldSetResponderCapture={() => true}
          onResponderGrant={handleGestureStart}
          onResponderMove={handleGestureMove}
          onResponderRelease={handleGestureRelease}
          onResponderTerminate={finishGesture}
          onResponderTerminationRequest={() => false}
          accessible={false}
        >
          {letters.map(letter => {
            const enabled = available.has(letter);

            const selected =
              activeLetter === letter;

            return (
              <Pressable
                key={letter}
                accessible={enabled}
                accessibilityRole="button"
                accessibilityLabel={`Jump to ${letter}`}
                accessibilityState={{
                  disabled: !enabled,
                }}
                disabled={!enabled}
                onPress={() => {
                  clearIndicatorTimer();
                  lastLetter.current = null;
                  selectLetter(letter);
                  finishGesture();
                }}
                style={[
                  styles.letterSlot,
                  selected && {
                    backgroundColor:
                      colors.selectedBackground,
                  },
                ]}
              >
                <View pointerEvents="none">
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.letterText,
                      {
                        color: selected
                          ? colors.accent
                          : enabled
                            ? colors.secondaryText
                            : colors.disabledText,

                        fontWeight: selected
                          ? "700"
                          : "500",
                      },
                    ]}
                  >
                    {letter}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* FLOATING LETTER INDICATOR */}

      {activeLetter !== null && (
        <View
          pointerEvents="none"
          style={styles.indicatorWrapper}
        >
          <View
            style={[
              styles.indicator,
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
                styles.indicatorText,
                {
                  color: colors.accent,
                },
              ]}
            >
              {activeLetter}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
  },

  trackWrapper: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 2,
    width: 30,
    justifyContent: "center",
  },

  track: {
    width: 30,
    maxHeight: "100%",
    alignItems: "stretch",
  },

  letterSlot: {
    flex: 1,

    alignItems: "center",
    justifyContent: "center",

    borderRadius: 6,
  },

  letterText: {
    fontSize: 12,
    textAlign: "center",
  },

  indicatorWrapper: {
    ...StyleSheet.absoluteFill,

    alignItems: "center",
    justifyContent: "center",
  },

  indicator: {
    width: 76,
    height: 76,

    alignItems: "center",
    justifyContent: "center",

    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,

    elevation: 5,
  },

  indicatorText: {
    fontSize: 36,
    fontWeight: "700",
  },
});

export default LibraryAlphabetIndex;
