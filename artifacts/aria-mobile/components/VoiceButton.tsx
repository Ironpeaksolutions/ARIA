import React, { useRef } from "react";
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";

interface VoiceButtonProps {
  onPressIn: () => void;
  onPressOut: () => void;
  isRecording: boolean;
  disabled?: boolean;
}

export function VoiceButton({ onPressIn, onPressOut, isRecording, disabled }: VoiceButtonProps) {
  const colors = useColors();
  const scale = useRef(new Animated.Value(1)).current;
  const ringOpacity = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(1)).current;

  function handlePressIn() {
    if (disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Animated.spring(scale, { toValue: 0.92, useNativeDriver: true }).start();
    Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(ringOpacity, { toValue: 0.6, duration: 400, useNativeDriver: true }),
          Animated.timing(ringScale, { toValue: 1.5, duration: 800, useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(ringOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
          Animated.timing(ringScale, { toValue: 1, duration: 0, useNativeDriver: true }),
        ]),
      ])
    ).start();
    onPressIn();
  }

  function handlePressOut() {
    if (disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
    ringOpacity.stopAnimation();
    ringScale.stopAnimation();
    Animated.timing(ringOpacity, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    Animated.timing(ringScale, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    onPressOut();
  }

  const activeColor = isRecording ? "#ef4444" : colors.primary;

  if (Platform.OS === "web") {
    return (
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        style={[styles.btn, { backgroundColor: colors.muted, borderColor: activeColor, opacity: disabled ? 0.4 : 1 }]}
      >
        <Feather name={isRecording ? "mic" : "mic"} size={20} color={activeColor} />
      </Pressable>
    );
  }

  return (
    <View style={styles.wrapper}>
      <Animated.View
        style={[
          styles.ring,
          { borderColor: activeColor, opacity: ringOpacity, transform: [{ scale: ringScale }] },
        ]}
      />
      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={disabled}
          style={[
            styles.btn,
            {
              backgroundColor: isRecording ? "#ef444420" : colors.muted,
              borderColor: activeColor,
              opacity: disabled ? 0.4 : 1,
            },
          ]}
        >
          <Feather name="mic" size={20} color={activeColor} />
        </Pressable>
      </Animated.View>
      {isRecording && (
        <Text style={[styles.hint, { color: "#ef4444" }]}>Release to send</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
  },
  btn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  hint: {
    position: "absolute",
    bottom: -18,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.5,
    fontFamily: "Inter_600SemiBold",
    width: 90,
    textAlign: "center",
  },
});
