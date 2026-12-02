import { StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { PressableScale } from "@/components/PressableScale";
import { colors, font } from "@/lib/theme";

type Variant = "primary" | "secondary" | "danger";

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * A pill, flat, no shadow: the one shape every control shares, from the
 * header's buttons to the tab bar. The secondary one is a filled `sunken`
 * pill rather than an outline, so a pair of buttons reads as two controls
 * of different weight, not one solid and one drawn.
 */
export function Button({ label, onPress, variant = "primary", disabled, style }: Props) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={[styles.base, styles[variant], disabled && styles.disabled, style]}
    >
      <Text
        style={[
          styles.label,
          variant === "primary" && styles.labelPrimary,
          variant === "danger" && styles.labelDanger,
        ]}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.sunken },
  danger: { backgroundColor: colors.background, borderWidth: 1.5, borderColor: colors.dangerSoft },
  disabled: { opacity: 0.35 },
  label: { color: colors.text, fontSize: 16, fontFamily: font.semibold },
  labelPrimary: { color: colors.accentText },
  labelDanger: { color: colors.danger },
});
