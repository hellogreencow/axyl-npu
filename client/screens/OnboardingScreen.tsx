import React, { useState } from "react";
import { View, StyleSheet, Pressable, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing } from "@/constants/theme";

const { width } = Dimensions.get("window");

const ONBOARDING_STEPS = [
  {
    title: "welcome to Axyl",
    description: "your minimalist ai companion",
  },
  {
    title: "300+ ai models",
    description: "chat with gpt-5, claude, gemini, llama, and many more",
  },
  {
    title: "on-device local ai",
    description: "download a model and run it offline on your phone",
  },
  {
    title: "create images",
    description: "generate stunning visuals with flux, dall-e, and seedream",
  },
  {
    title: "search the web",
    description: "get real-time information and research",
  },
  {
    title: "your data, your privacy",
    description: "memories stay on device by default. local ai runs offline",
  },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { completeOnboarding } = useAuth();
  const [step, setStep] = useState(0);

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step < ONBOARDING_STEPS.length - 1) {
      setStep(step + 1);
    } else {
      completeOnboarding();
    }
  };

  const handleSkip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    completeOnboarding();
  };

  const currentStep = ONBOARDING_STEPS[step];

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <View style={[styles.content, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + Spacing.xl }]}>
        <Pressable style={styles.skipButton} onPress={handleSkip}>
          <ThemedText style={[styles.skipText, { color: theme.textTertiary }]}>skip</ThemedText>
        </Pressable>

        <View style={styles.center}>
          <Animated.View key={step} entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)}>
            <ThemedText style={[styles.title, { color: theme.text }]}>{currentStep.title}</ThemedText>
            <ThemedText style={[styles.description, { color: theme.textSecondary }]}>
              {currentStep.description}
            </ThemedText>
          </Animated.View>
        </View>

        <View style={styles.footer}>
          <View style={styles.dots}>
            {ONBOARDING_STEPS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  { backgroundColor: i === step ? theme.text : theme.textTertiary },
                ]}
              />
            ))}
          </View>

          <Pressable style={styles.nextButton} onPress={handleNext}>
            <ThemedText style={[styles.nextText, { color: theme.text }]}>
              {step === ONBOARDING_STEPS.length - 1 ? "get started" : "next"}
            </ThemedText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  skipButton: {
    alignSelf: "flex-end",
    padding: Spacing.sm,
  },
  skipText: {
    fontSize: 14,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 28,
    fontWeight: "300",
    textAlign: "center",
    marginBottom: Spacing.lg,
    lineHeight: 40,
  },
  description: {
    fontSize: 16,
    textAlign: "center",
    lineHeight: 24,
    maxWidth: width * 0.8,
  },
  footer: {
    alignItems: "center",
    paddingBottom: Spacing.xl,
  },
  dots: {
    flexDirection: "row",
    marginBottom: Spacing["2xl"],
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginHorizontal: 4,
  },
  nextButton: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing["2xl"],
  },
  nextText: {
    fontSize: 18,
    fontWeight: "500",
  },
});
