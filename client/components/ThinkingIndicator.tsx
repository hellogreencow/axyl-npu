import React, { useEffect, useState, useRef, useMemo } from "react";
import { View, StyleSheet, Animated, Easing } from "react-native";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "./ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";

type ThinkingAction = "thinking" | "searching" | "generating";

interface ThinkingIndicatorProps {
  action: ThinkingAction;
  message?: string;
}

function generateThinkingSteps(message: string): string[] {
  const lower = message.toLowerCase();
  const words = message.split(/\s+/).slice(0, 6).join(" ");
  const topic = words.length > 30 ? words.slice(0, 30) + "..." : words;
  
  if (/\b(how|explain|what is|tell me about)\b/.test(lower)) {
    return [
      `breaking down "${topic}"`,
      "recalling relevant knowledge",
      "structuring explanation",
      "simplifying concepts",
      "preparing clear response",
    ];
  }
  
  if (/\b(code|function|bug|error|fix|implement)\b/.test(lower)) {
    return [
      "analyzing the problem",
      "considering approaches",
      "writing solution",
      "checking for edge cases",
      "finalizing code",
    ];
  }
  
  if (/\b(compare|difference|vs|better)\b/.test(lower)) {
    return [
      "identifying key aspects",
      "analyzing first option",
      "analyzing second option",
      "weighing pros and cons",
      "forming conclusion",
    ];
  }
  
  if (/\b(help|advice|should i|recommend)\b/.test(lower)) {
    return [
      "understanding your situation",
      "considering options",
      "evaluating trade-offs",
      "forming recommendation",
      "crafting response",
    ];
  }
  
  if (/\b(write|create|draft|compose)\b/.test(lower)) {
    return [
      "understanding requirements",
      "planning structure",
      "drafting content",
      "refining language",
      "polishing output",
    ];
  }

  return [
    `parsing "${topic}"`,
    "connecting ideas",
    "reasoning through options",
    "synthesizing thoughts",
    "composing response",
  ];
}

function generateSearchSteps(message: string): string[] {
  const words = message.split(/\s+/).slice(0, 4).join(" ");
  const topic = words.length > 25 ? words.slice(0, 25) + "..." : words;
  
  return [
    `searching for "${topic}"`,
    "scanning top results",
    "reading relevant pages",
    "cross-referencing sources",
    "extracting key facts",
    "compiling findings",
  ];
}

function generateImageSteps(message: string): string[] {
  const words = message.split(/\s+/).filter(w => 
    !["generate", "create", "make", "draw", "image", "picture", "of", "a", "an", "the"].includes(w.toLowerCase())
  ).slice(0, 4).join(" ");
  const subject = words.length > 20 ? words.slice(0, 20) + "..." : words || "your image";
  
  return [
    `envisioning "${subject}"`,
    "setting composition",
    "rendering base shapes",
    "adding colors and lighting",
    "refining details",
    "finalizing image",
  ];
}

export function ThinkingIndicator({ action, message = "" }: ThinkingIndicatorProps) {
  const { theme } = useTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;

  const steps = useMemo(() => {
    if (action === "searching") {
      return generateSearchSteps(message);
    } else if (action === "generating") {
      return generateImageSteps(message);
    }
    return generateThinkingSteps(message);
  }, [action, message]);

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
    setStepIndex(0);
  }, [message]);

  useEffect(() => {
    const interval = setInterval(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start(() => {
        setStepIndex((prev) => (prev + 1) % steps.length);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }).start();
      });
    }, 2000);

    return () => clearInterval(interval);
  }, [fadeAnim, steps.length]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Animated.View style={{ transform: [{ rotate: spin }] }}>
          <Feather name={icon as any} size={14} color={theme.primaryAccent} />
        </Animated.View>
        <ThemedText style={[styles.headerText, { color: theme.primaryAccent }]}>
          {action === "searching" ? "researching" : action === "generating" ? "creating" : "thinking"}
        </ThemedText>
      </View>
      <View style={styles.stepContainer}>
        <View style={[styles.stepLine, { backgroundColor: theme.backgroundSecondary }]} />
        <Animated.View style={[styles.stepContent, { opacity: fadeAnim }]}>
          <View style={[styles.stepDot, { backgroundColor: theme.primaryAccent }]} />
          <ThemedText style={[styles.stepText, { color: theme.textSecondary }]} numberOfLines={2}>
            {steps[stepIndex]}
          </ThemedText>
        </Animated.View>
      </View>
      <View style={styles.progress}>
        {steps.map((_, i) => (
          <View
            key={i}
            style={[
              styles.progressDot,
              {
                backgroundColor: i <= stepIndex ? theme.primaryAccent : theme.backgroundSecondary,
                opacity: i <= stepIndex ? 1 : 0.5,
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  headerText: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  stepContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginLeft: 6,
  },
  stepLine: {
    width: 2,
    height: 24,
    marginRight: Spacing.sm,
  },
  stepContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: Spacing.xs,
  },
  stepText: {
    fontSize: 14,
    flex: 1,
  },
  progress: {
    flexDirection: "row",
    gap: 3,
    marginTop: Spacing.sm,
    marginLeft: 8,
  },
  progressDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
