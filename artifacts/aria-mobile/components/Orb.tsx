import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import type { OrbState } from "@/context/AriaContext";

interface OrbProps {
  state: OrbState;
  size?: number;
}

export function Orb({ state, size = 160 }: OrbProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.8)).current;
  const rotation = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    scale.stopAnimation();
    opacity.stopAnimation();
    rotation.stopAnimation();
    glow.stopAnimation();

    if (state === "idle") {
      Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(scale, { toValue: 1.04, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 0.3, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(scale, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.8, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ]),
        ])
      ).start();
    } else if (state === "listen") {
      Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(scale, { toValue: 1.15, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 1, duration: 750, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(scale, { toValue: 1.05, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 0.5, duration: 750, useNativeDriver: true }),
          ]),
        ])
      ).start();
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    } else if (state === "process") {
      Animated.loop(
        Animated.timing(rotation, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true })
      ).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 0.7, duration: 500, useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0.2, duration: 500, useNativeDriver: true }),
        ])
      ).start();
      Animated.timing(scale, { toValue: 1.1, duration: 300, useNativeDriver: true }).start();
    } else if (state === "speak") {
      Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(scale, { toValue: 1.25, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 1, duration: 250, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(scale, { toValue: 1.1, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 0.4, duration: 250, useNativeDriver: true }),
          ]),
        ])
      ).start();
    }
  }, [state]);

  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.6] });

  const half = size / 2;
  const glowSize = size * 1.8;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Animated.View
        style={[
          styles.glow,
          {
            width: glowSize,
            height: glowSize,
            borderRadius: glowSize / 2,
            left: -(glowSize - size) / 2,
            top: -(glowSize - size) / 2,
            opacity: glowOpacity,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ring2,
          {
            width: size * 1.3,
            height: size * 1.3,
            borderRadius: size * 0.65,
            left: -(size * 0.15),
            top: -(size * 0.15),
            opacity: glowOpacity,
            transform: [{ rotate: spin }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orb,
          {
            width: size,
            height: size,
            borderRadius: half,
            opacity,
            transform: [{ scale }, { rotate: state === "process" ? spin : "0deg" }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.innerGlow,
          {
            width: size * 0.5,
            height: size * 0.5,
            borderRadius: size * 0.25,
            left: size * 0.25,
            top: size * 0.25,
            opacity: glowOpacity,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  glow: {
    position: "absolute",
    backgroundColor: "#22d3ee",
    shadowColor: "#22d3ee",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 40,
  },
  ring2: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "#22d3ee",
    backgroundColor: "transparent",
  },
  orb: {
    position: "absolute",
    backgroundColor: "#0c3a47",
    borderWidth: 1.5,
    borderColor: "#22d3ee",
    shadowColor: "#22d3ee",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
  },
  innerGlow: {
    position: "absolute",
    backgroundColor: "#22d3ee",
  },
});
