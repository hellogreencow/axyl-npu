import React, { useEffect, useState, useRef } from "react";
import { View, StyleSheet, Animated, Easing } from "react-native";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "./ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";

type ThinkingAction = "thinking" | "searching" | "generating";

interface ThinkingIndicatorProps {
  action: ThinkingAction;
}

const THINKING_STEPS = [
  "understanding your question",
  "analyzing context",
  "formulating response",
  "crafting reply",
];

const SEARCHING_STEPS = [
  "searching the web",
  "analyzing sources",
  "extracting information",
  "synthesizing results",
];

const GENERATING_STEPS = [
  "understanding your vision",
  "preparing canvas",
  "generating image",
  "adding details",
];

export function ThinkingIndicator({ action }: ThinkingIndicatorProps) {
  const { theme } = useTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;

  const steps = action === "searching" 
    ? SEARCHING_STEPS 
    : action === "generating" 
      ? GENERATING_STEPS 
      : THINKING_STEPS;

  const icon = action === "searching" 
    ? "globe" 
    : action === "generating" 
      ? "image" 
      : "cpu";

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 2000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spinLoop.start();

    return () => spinLoop.stop();
  }, [spinAnim]);

  useEffect(() => {
    const interval = setInterval(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => {
        setStepIndex((prev) => (prev + 1) % steps.length);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }).start();
      });
    }, 2500);

    return () => clearInterval(interval);
  }, [fadeAnim, steps.length]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Animated.View style={{ transform: [{ rotate: spin }] }}>
          <Feather name={icon as any} size={14} color={theme.primaryAccent} />
        </Animated.View>
        <Animated.View style={{ opacity: fadeAnim }}>
          <ThemedText style={[styles.text, { color: theme.textSecondary }]}>
            {steps[stepIndex]}
          </ThemedText>
        </Animated.View>
      </View>
      <View style={styles.dots}>
        {steps.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor: i === stepIndex ? theme.primaryAccent : theme.backgroundSecondary,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    alignItems: "flex-start",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  text: {
    fontSize: 14,
  },
  dots: {
    flexDirection: "row",
    gap: 4,
    marginTop: Spacing.xs,
    marginLeft: 22,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
