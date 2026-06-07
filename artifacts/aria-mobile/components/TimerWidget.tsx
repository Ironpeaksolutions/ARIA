import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";

interface TimerWidgetProps {
  secondsLeft: number;
  label: string;
  isFinished: boolean;
  onDismiss: () => void;
}

function formatTime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TimerWidget({ secondsLeft, label, isFinished, onDismiss }: TimerWidgetProps) {
  const colors = useColors();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isFinished) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.04, duration: 400, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 400, useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulse.setValue(1);
    }
  }, [isFinished]);

  const borderColor = isFinished ? "#ef4444" : colors.primary;
  const bgColor = isFinished ? "#ef444415" : colors.muted;

  return (
    <Animated.View
      style={[
        styles.container,
        { backgroundColor: bgColor, borderColor },
        { transform: [{ scale: pulse }] },
      ]}
    >
      <View style={styles.left}>
        <Feather name="clock" size={16} color={borderColor} />
        <View>
          <Text style={[styles.time, { color: borderColor }]}>{formatTime(secondsLeft)}</Text>
          {label ? <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text> : null}
        </View>
      </View>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onDismiss();
        }}
        style={styles.dismissBtn}
        hitSlop={8}
      >
        <Feather name="x" size={16} color={colors.mutedForeground} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  time: {
    fontSize: 22,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  label: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  dismissBtn: {
    padding: 4,
  },
});
