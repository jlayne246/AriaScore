
import React from "react";

import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";

import {
  useAppTheme,
} from "../utils/theme/useAppTheme";

interface DeleteModalProps {
  itemId: number;

  title?: string;
  confirmLabel?: string;
  message?: string;

  onCancel: () => void;
  onDelete: (itemId: number) => void;
}

const DeleteModal: React.FC<DeleteModalProps> = ({
  itemId,

  title = "Confirm Deletion",
  message = "Are you sure you want to delete?",

  confirmLabel = "Delete",

  onCancel,
  onDelete,
}) => {
  const { colors } = useAppTheme();

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View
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
              {
                color: colors.text,
              },
            ]}
          >
            {title}
          </Text>

          <Text
            style={[
              styles.message,
              {
                color: colors.secondaryText,
              },
            ]}
          >
            {message}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              onPress={onCancel}

              style={[
                styles.button,
                {
                  backgroundColor:
                    colors.surfaceSecondary,
                },
              ]}
            >
              <Text
                style={[
                  styles.buttonText,
                  {
                    color: colors.text,
                  },
                ]}
              >
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              onPress={() => onDelete(itemId)}

              style={[
                styles.button,
                {
                  backgroundColor: colors.danger,
                },
              ]}
            >
              <Text
                style={[
                  styles.buttonText,
                  {
                    color: colors.onDanger,
                  },
                ]}
              >
                {confirmLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  dialog: {
    width: "100%",
    maxWidth: 420,

    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,

    padding: 24,
    elevation: 8,
  },

  title: {
    fontSize: 20,
    fontWeight: "600",
    lineHeight: 26,
    marginBottom: 12,
  },

  message: {
    fontSize: 15,
    lineHeight: 23,
  },

  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",

    marginTop: 28,
    gap: 24,
  },

  button: {
    minWidth: 100,
    minHeight: 44,

    paddingHorizontal: 20,
    paddingVertical: 12,

    borderRadius: 10,

    alignItems: "center",
    justifyContent: "center",
  },

  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});

export default DeleteModal;
