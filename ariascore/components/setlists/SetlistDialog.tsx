
import React, {
  ReactNode,
  useRef,
  useState,
} from "react";

import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import { useAppTheme } from "../../utils/theme/useAppTheme";

interface Props {
  title: string;
  description?: string;

  children: ReactNode;

  confirmLabel?: string;
  confirmDisabled?: boolean;
  hideCancel?: boolean;

  destructive?: boolean;

  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export default function SetlistDialog({
  title,
  description,
  children,

  confirmLabel = "Save",
  confirmDisabled = false,
  hideCancel = false,

  destructive = false,

  onCancel,
  onConfirm,
}: Props) {
  const { colors } = useAppTheme();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busyRef = useRef(false);

  const handleConfirm = async () => {
    if (busyRef.current || confirmDisabled) return;

    busyRef.current = true;
    setBusy(true);
    setError(null);

    try {
      await onConfirm();

      onCancel();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to complete this operation."
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleCancel = () => {
    if (!busyRef.current) {
      onCancel();
    }
  };

  const disabled = busy || confirmDisabled;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : "height"
        }
        style={[
          styles.overlay,
          {
            backgroundColor: colors.overlay,
          },
        ]}
      >
        <View
          accessibilityViewIsModal
          style={[
            styles.dialog,
            {
              backgroundColor: colors.elevated,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.title,
              { color: colors.text },
            ]}
          >
            {title}
          </Text>

          {!!description && (
            <Text
              style={[
                styles.description,
                {
                  color: colors.secondaryText,
                },
              ]}
            >
              {description}
            </Text>
          )}

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}

            {!!error && (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.error,
                  { color: colors.danger },
                ]}
              >
                {error}
              </Text>
            )}
          </ScrollView>

          <View style={styles.actions}>
            {!hideCancel && <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={handleCancel}
              style={[
                styles.button,
                {
                  backgroundColor:
                    colors.surfaceSecondary,

                  opacity: busy ? 0.5 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.buttonLabel,
                  { color: colors.text },
                ]}
              >
                Cancel
              </Text>
            </TouchableOpacity>}

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{
                disabled,
                busy,
              }}
              disabled={disabled}
              onPress={handleConfirm}
              style={[
                styles.button,
                {
                  backgroundColor: destructive
                    ? colors.danger
                    : colors.accent,
                  opacity: disabled ? 0.5 : 1,
                },
              ]}
            >
              {busy ? (
                <ActivityIndicator
                  size="small"
                  color={colors.onAccent}
                />
              ) : (
                <Text
                  style={[
                    styles.buttonLabel,
                    {
                      color: destructive
                        ? colors.onDanger
                        : colors.onAccent,
                    },
                  ]}
                >
                  {confirmLabel}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },

  dialog: {
    width: "100%",
    maxWidth: 520,
    maxHeight: "85%",
    padding: 24,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 8,
  },

  title: {
    fontSize: 22,
    fontWeight: "700",
  },

  description: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },

  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },

  content: {
    paddingVertical: 20,
    gap: 16,
  },

  error: {
    fontSize: 14,
    lineHeight: 20,
  },

  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 24,
    paddingTop: 8,
  },

  button: {
    minWidth: 96,
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },

  buttonLabel: {
    fontSize: 15,
    fontWeight: "600",
  },
});
