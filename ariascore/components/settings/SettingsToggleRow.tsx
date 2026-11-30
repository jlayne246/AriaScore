import { Switch, View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";

type Props = {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange(value: boolean): void;
  disabled?: boolean;
};

export default function SettingsToggleRow({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: Props) {
  const { colors } = useAppTheme();

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        padding: 16,
        gap: 12,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon && (
        <Ionicons
          name={icon}
          size={22}
          color={colors.accent}
          style={{ width: 26 }}
        />
      )}

      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: colors.text }}>
          {title}
        </Text>

        {subtitle && (
          <Text style={{ color: colors.secondaryText, marginTop: 2 }}>
            {subtitle}
          </Text>
        )}
      </View>

      <Switch
        value={value}
        onValueChange={onValueChange}
        thumbColor={value ? colors.accent : colors.thumbInactive}
        trackColor={{
          false: colors.trackInactive,
          true: colors.trackActive,
        }}
        disabled={disabled}
      />
    </TouchableOpacity>
  );
}