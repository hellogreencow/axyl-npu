import React, { useEffect, useState, useRef, useMemo } from "react";
import { View, StyleSheet, Animated } from "react-native";
import { ThemedText } from "./ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";

type ThinkingAction = "thinking" | "searching" | "generating";

interface ThinkingIndicatorProps {
  action: ThinkingAction;
  message?: string;
  onSkip?: () => void;
}

function generateSteps(action: ThinkingAction, message: string): string[] {
  const lower = message.toLowerCase();
  
  if (action === "searching") {
    return [
      "> searching...",
      "> scanning results",
      "> reading pages",
      "> extracting data",
      "> compiling",
    ];
  }
  
  if (action === "generating") {
    return [
      "> initializing",
      "> composing",
      "> rendering",
      "> refining",
      "> finalizing",
    ];
  }

  if (/\b(code|function|bug|error|fix)\b/.test(lower)) {
    return [
      "> parsing",
      "> analyzing",
      "> solving",
      "> writing",
      "> checking",
    ];
  }

  return [
    "> reading",
    "> thinking",
    "> reasoning",
    "> composing",
    "> writing",
  ];
}

export function ThinkingIndicator({ action, message = "", onSkip }: ThinkingIndicatorProps) {
  const { theme } = useTheme();
  const [visibleSteps, setVisibleSteps] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const steps = useMemo(() => generateSteps(action, message), [action, message]);

  useEffect(() => {
    setVisibleSteps([]);
    setCurrentIndex(0);
  }, [message, action]);

  useEffect(() => {
    if (currentIndex >= steps.length) return;

    const timer = setTimeout(() => {
      setVisibleSteps(prev => [...prev, steps[currentIndex]]);
      setCurrentIndex(prev => prev + 1);
      
      Animated.sequence([
        Animated.timing(fadeAnim, { toValue: 1, duration: 100, useNativeDriver: true }),
      ]).start();
    }, currentIndex === 0 ? 200 : 1200);

    return () => clearTimeout(timer);
  }, [currentIndex, steps, fadeAnim]);

  useEffect(() => {
    if (currentIndex >= steps.length && steps.length > 0) {
      const loopTimer = setTimeout(() => {
        setVisibleSteps([]);
        setCurrentIndex(0);
      }, 2000);
      return () => clearTimeout(loopTimer);
    }
  }, [currentIndex, steps.length]);

  return (
    <View style={styles.container}>
      {visibleSteps.map((step, i) => (
        <ThemedText 
          key={i} 
          style={[
            styles.step, 
            { color: i === visibleSteps.length - 1 ? theme.textSecondary : theme.border }
          ]}
        >
          {step}
        </ThemedText>
      ))}
      {visibleSteps.length > 0 && visibleSteps.length < steps.length ? (
        <ThemedText style={[styles.cursor, { color: theme.textSecondary }]}>_</ThemedText>
      ) : null}
      {onSkip ? (
        <ThemedText 
          style={[styles.skip, { color: theme.border }]}
          onPress={onSkip}
        >
          [skip]
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  step: {
    fontSize: 12,
    fontFamily: "monospace",
    marginBottom: 2,
  },
  cursor: {
    fontSize: 12,
    fontFamily: "monospace",
  },
  skip: {
    fontSize: 11,
    fontFamily: "monospace",
    marginTop: Spacing.sm,
  },
});
