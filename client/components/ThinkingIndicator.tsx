import React, { useEffect, useState, useMemo } from "react";
import { View, StyleSheet } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing, interpolate } from "react-native-reanimated";
import { ThemedText } from "./ThemedText";
import { GeneratingAnimation } from "./GeneratingAnimation";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";

type ThinkingAction = "thinking" | "searching" | "generating" | "generating_video" | "using_tool";

interface ThinkingIndicatorProps {
  action: ThinkingAction;
  message?: string;
  onSkip?: () => void;
  externalSteps?: string[];
  toolName?: string;
}

function analyzeQueryComplexity(message: string): { isComplex: boolean; aspects: string[] } {
  const lower = message.toLowerCase();
  const aspects: string[] = [];
  
  if (/\b(compare|vs|versus|difference between|better)\b/.test(lower)) {
    aspects.push("comparing options");
  }
  if (/\b(pros and cons|advantages|disadvantages|tradeoffs)\b/.test(lower)) {
    aspects.push("weighing tradeoffs");
  }
  if (/\b(why|how does|explain|what causes)\b/.test(lower)) {
    aspects.push("finding the reasoning");
  }
  if (/\b(best|should i|recommend|which)\b/.test(lower)) {
    aspects.push("considering your needs");
  }
  if (/\b(step by step|how to|guide|tutorial)\b/.test(lower)) {
    aspects.push("planning the steps");
  }
  if (/\b(analyze|review|evaluate|assess)\b/.test(lower)) {
    aspects.push("deep analysis");
  }
  if (/\b(code|function|bug|error|debug)\b/.test(lower)) {
    aspects.push("reading the code");
    aspects.push("finding the issue");
  }
  if (/\b(math|calculate|equation|formula)\b/.test(lower)) {
    aspects.push("working through the math");
  }
  
  return {
    isComplex: message.length > 80 || aspects.length >= 2,
    aspects,
  };
}

function generateContextualSteps(action: ThinkingAction, message: string, toolName?: string): string[] {
  const words = message.split(/\s+/).slice(0, 4).join(" ");
  const topic = words.length > 25 ? words.slice(0, 25) : words;
  const lower = message.toLowerCase();
  const { isComplex, aspects } = analyzeQueryComplexity(message);
  
  if (action === "using_tool" && toolName) {
    const shortName = toolName.slice(0, 20);
    return [
      `calling ${shortName}`,
      "sending request",
      "processing response",
      "parsing results",
    ];
  }
  
  if (action === "searching") {
    const searchTerms = message.replace(/\b(search|look up|find|what is|who is|how to|when did|where is|latest|current)\b/gi, '').trim().slice(0, 30);
    return [
      `searching "${searchTerms || topic}"`,
      "querying sources",
      "reading results",
      "extracting facts",
      "cross-referencing",
      "synthesizing answer",
    ];
  }
  
  if (action === "generating") {
    const subject = message.replace(/\b(generate|create|make|draw|design|imagine|picture of|image of|an|a|the)\b/gi, '').trim().slice(0, 25);
    return [
      `imagining "${subject || topic}"`,
      "composing scene",
      "adding details",
      "refining style",
      "rendering",
    ];
  }

  if (/\b(table|chart|list|organize|data)\b/.test(lower)) {
    const steps = [`thinking about "${topic}"`, "organizing data", "building table"];
    if (/\b(code|snippet|sample|example|python|javascript|typescript)\b/.test(lower)) {
      steps.push("writing code", "formatting snippet");
    }
    if (/\b(and|then|also|plus)\b/.test(lower)) {
      steps.push("preparing next section");
    }
    steps.push("polishing response");
    return steps;
  }

  if (/\b(snippet|sample|example)\b/.test(lower) && /\b(code|python|javascript|typescript|java|c\+\+|rust|go|ruby|php|swift|html|css)\b/.test(lower)) {
    return [
      `thinking about "${topic}"`,
      "planning the code",
      "writing snippet",
      "adding comments",
      "formatting",
    ];
  }

  if (isComplex) {
    const steps = [`thinking about "${topic}"`];
    steps.push("breaking down the question");
    steps.push(...aspects.slice(0, 3));
    steps.push("connecting insights");
    steps.push("forming answer");
    return steps;
  }

  if (/\b(code|function|bug|error|fix|debug)\b/.test(lower)) {
    return [
      "reading the code",
      "understanding the logic",
      "finding the issue",
      "writing solution",
      "checking edge cases",
    ];
  }

  if (/\b(how|explain|what is)\b/.test(lower)) {
    return [
      `understanding "${topic}"`,
      "gathering context",
      "finding examples",
      "explaining simply",
    ];
  }

  if (/\b(help|advice|should|recommend)\b/.test(lower)) {
    return [
      "considering your situation",
      "evaluating options",
      "weighing tradeoffs",
      "forming recommendation",
    ];
  }

  if (/\b(write|draft|compose|create)\b/.test(lower)) {
    return [
      "understanding the goal",
      "drafting structure",
      "writing content",
      "refining",
    ];
  }

  return [
    `thinking about "${topic}"`,
    "connecting ideas",
    "forming response",
  ];
}

export function ThinkingIndicator({ action, message = "", onSkip, externalSteps, toolName }: ThinkingIndicatorProps) {
  const { theme } = useTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const slideAnim = useSharedValue(0);
  const opacityAnim = useSharedValue(1);

  const steps = useMemo(() => {
    if (externalSteps && externalSteps.length > 0) {
      return externalSteps;
    }
    return generateContextualSteps(action, message, toolName);
  }, [action, message, externalSteps, toolName]);

  const { isComplex } = useMemo(() => analyzeQueryComplexity(message), [message]);
  const intervalDuration = isComplex ? 1800 : 1200;

  useEffect(() => {
    setStepIndex(0);
    slideAnim.value = 0;
    opacityAnim.value = 1;
  }, [message, action, externalSteps, toolName]);

  useEffect(() => {
    const interval = setInterval(() => {
      // Fade out + slide up
      slideAnim.value = withTiming(-20, { duration: 200, easing: Easing.out(Easing.cubic) });
      opacityAnim.value = withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) });

      // After 200ms timeout, update step index and fade in
      setTimeout(() => {
        setStepIndex(prev => (prev + 1) % steps.length);
        slideAnim.value = 20;
        opacityAnim.value = 0;
        slideAnim.value = withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) });
        opacityAnim.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
      }, 220);
    }, intervalDuration);

    return () => clearInterval(interval);
  }, [steps.length, intervalDuration]);

  const animatedTextStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: slideAnim.value },
      { perspective: 1000 },
      { rotateX: `${interpolate(slideAnim.value, [-20, 0, 20], [-15, 0, 15])}deg` },
    ],
    opacity: opacityAnim.value,
  }));

  if (action === "generating" || action === "generating_video") {
    return (
      <GeneratingAnimation 
        type={action === "generating_video" ? "video" : "image"} 
        prompt={message} 
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.textWrapper}>
        <Animated.View style={animatedTextStyle}>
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
