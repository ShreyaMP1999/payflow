import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  TextInput,
  TextInputProps,
} from "react-native";
export const ink = "#142f35",
  green = "#086857",
  muted = "#52696c";
export const css = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f2f5f3" },
  row: { flexDirection: "row", alignItems: "center", gap: 9, flexWrap: "wrap" },
  card: {
    backgroundColor: "white",
    borderRadius: 18,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: "#dde6e2",
  },
  title: { fontSize: 24, fontWeight: "700", color: ink, letterSpacing: -0.7 },
  label: { fontSize: 16, fontWeight: "600", color: ink },
  sub: { color: muted, fontSize: 14 },
  eyebrow: {
    color: green,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  input: {
    backgroundColor: "white",
    borderColor: "#cad9d5",
    borderWidth: 1,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 12,
    fontSize: 16,
    color: ink,
  },
});
export function Button({
  label,
  press,
  primary = false,
  disabled = false,
}: {
  label: string;
  press: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => ({
        paddingHorizontal: 14,
        minHeight: 44,
        borderRadius: 12,
        justifyContent: "center",
        backgroundColor: primary ? green : "#e2eee9",
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      })}
    >
      <Text
        style={{
          textAlign: "center",
          color: primary ? "white" : green,
          fontSize: 15,
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Input(props: TextInputProps) {
  return (
    <TextInput
      accessibilityLabel={props.placeholder}
      placeholderTextColor={muted}
      autoCapitalize="none"
      {...props}
      style={[css.input, props.style]}
    />
  );
}
export function Row({ children }: { children: React.ReactNode }) {
  return <View style={css.row}>{children}</View>;
}
