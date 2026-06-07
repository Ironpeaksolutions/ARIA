import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import type { Model } from "@/context/AriaContext";

interface ModelSwitcherProps {
  model: Model;
  onSelect: (m: Model) => void;
}

const MODELS: { key: Model; label: string }[] = [
  { key: "gpt", label: "GPT" },
  { key: "claude", label: "CLAUDE" },
  { key: "gemini", label: "GEMINI" },
];

export function ModelSwitcher({ model, onSelect }: ModelSwitcherProps) {
  const colors = useColors();

  function handleSelect(m: Model) {
    if (m === model) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelect(m);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.muted, borderColor: colors.border }]}>
      {MODELS.map(({ key, label }) => {
        const active = key === model;
        return (
          <Pressable
            key={key}
            onPress={() => handleSelect(key)}
            style={({ pressed }) => [
              styles.tab,
              active && { backgroundColor: colors.primary },
              pressed && !active && { opacity: 0.6 },
            ]}
          >
            <Text style={[styles.label, { color: active ? colors.primaryForeground : colors.mutedForeground }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden",
    alignSelf: "center",
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    fontFamily: "Inter_700Bold",
  },
});
