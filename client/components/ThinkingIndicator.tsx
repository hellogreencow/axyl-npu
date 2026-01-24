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

function generateContextualSteps(action: ThinkingAction, message: string): string[] {
  const words = message.split(/\s+/).slice(0, 4).join(" ");
  const topic = words.length > 20 ? words.slice(0, 20) : words;
  const lower = message.toLowerCase();
  
  if (action === "searching") {
    return [
      `searching "${topic}"`,
      "scanning results",
      "reading sources",
      "extracting facts",
      "forming answer",
    ];
  }
  
  if (action === "generating") {
    return [
      `imagining "${topic}"`,
      "composing scene",
      "adding details",
      "rendering",
    ];
  }

  if (/\b(how|explain|what is)\b/.test(lower)) {
    return [
      `understanding "${topic}"`,
      "breaking it down",
      "finding examples",
      "explaining simply",
    ];
  }

  if (/\b(code|function|bug|error|fix)\b/.test(lower)) {
    return [
      "reading the code",
      "finding the issue",
      "writing solution",
      "checking edge cases",
    ];
  }

  if (/\b(help|advice|should)\b/.test(lower)) {
    return [
      "considering options",
      "weighing tradeoffs",
      "forming recommendation",
    ];
  }

  return [
    `thinking about "${topic}"`,
    "connecting ideas",
    "forming response",
  ];
}

export function ThinkingIndicator({ action, message = "", onSkip }: ThinkingIndicatorProps) {
  const { theme } = useTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const steps = useMemo(() => generateContextualSteps(action, message), [action, message]);

  useEffect(() => {
    setStepIndex(0);
    slideAnim.setValue(0);
    opacityAnim.setValue(1);
  }, [message, action]);

  useEffect(() => {
    const interval = setInterval(() => {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -20,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setStepIndex(prev => (prev + 1) % steps.length);
        slideAnim.setValue(20);
        opacityAnim.setValue(0);
        
        Animated.parallel([
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
        ]).start();
      });
    }, 1800);

    return () => clearInterval(interval);
  }, [steps.length, slideAnim, opacityAnim]);

  return (
    <View style={styles.container}>
      <View style={styles.textWrapper}>
        <Animated.View
          style={{
            transform: [
              { translateY: slideAnim },
              { perspective: 1000 },
              { rotateX: slideAnim.interpolate({
                inputRange: [-20, 0, 20],
                outputRange: ['-15deg', '0deg', '15deg'],
              })},
            ],
            opacity: opacityAnim,
          }}
        >
          <ThemedText style={[styles.text, { color: theme.textSecondary }]}>
            {steps[stepIndex]}
          </ThemedText>
        </Animated.View>
      </View>
      {onSkip ? (
        <ThemedText 
          style={[styles.skip, { color: theme.border }]}
          onPress={onSkip}
        >
          skip
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  textWrapper: {
    height: 24,
    overflow: "hidden",
    justifyContent: "center",
  },
  text: {
    fontSize: 14,
  },
  skip: {
    fontSize: 12,
  },
});
