import React, { useState, useEffect, useRef } from "react";
import { View, StyleSheet, TextInput, Pressable, ScrollView, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { GeneratingAnimation } from "@/components/GeneratingAnimation";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";

const ASPECT_RATIOS = [
  { id: "16:9", label: "Wide", icon: "monitor" as const },
  { id: "9:16", label: "Tall", icon: "smartphone" as const },
];

const DURATIONS = [
  { id: 4, label: "4s" },
  { id: 6, label: "6s" },
  { id: 8, label: "8s" },
];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function VideoGenerationScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { user, credits } = useAuth();

  const [prompt, setPrompt] = useState("");
  const [selectedAspectRatio, setSelectedAspectRatio] = useState("16:9");
  const [selectedDuration, setSelectedDuration] = useState(8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [operationName, setOperationName] = useState<string | null>(null);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const tier = credits?.subscriptionTier || "free";
  const hasVideoAccess = tier === "creator" || tier === "unlimited";

  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, []);

  const pollForVideo = async (opName: string) => {
    try {
      const response = await apiRequest("GET", `/api/video-status?name=${encodeURIComponent(opName)}`);
      const data = await response.json();

      if (data.done) {
        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
        
        if (data.videoUrl) {
          setGeneratedVideoUrl(data.videoUrl);
          setStatusMessage("Video ready!");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
          setStatusMessage("Video generation completed but no URL returned");
        }
        setIsGenerating(false);
        setOperationName(null);
      } else {
        setStatusMessage("Processing your video...");
      }
    } catch (error) {
      console.error("Status check error:", error);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || isGenerating) return;

    setIsGenerating(true);
    setGeneratedVideoUrl(null);
    setStatusMessage("Starting video generation...");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const visitorId = user?.id || "";
      
      const response = await apiRequest("POST", "/api/generate-video", {
        prompt: prompt.trim(),
        visitorId,
        duration: selectedDuration,
        aspectRatio: selectedAspectRatio,
      });

      const data = await response.json();

      if (data.error) {
        Alert.alert("Error", data.error);
        setIsGenerating(false);
        return;
      }

      if (data.operationName) {
        setOperationName(data.operationName);
        setStatusMessage("Video is being generated...");
        
        pollingRef.current = setInterval(() => {
          pollForVideo(data.operationName);
        }, 5000);
      }
    } catch (error) {
      console.error("Video generation error:", error);
      Alert.alert("Error", "Failed to start video generation. Creator subscription required.");
      setIsGenerating(false);
    }
  };

  const canGenerate = prompt.trim().length > 0 && !isGenerating && hasVideoAccess;

  if (!hasVideoAccess) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: headerHeight + Spacing.xl,
            paddingBottom: tabBarHeight + Spacing["3xl"],
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      >
        <View style={styles.header}>
          <View style={[styles.iconContainer, { backgroundColor: "#8B5CF6" }]}>
            <Feather name="lock" size={28} color="#FFFFFF" />
          </View>
          <ThemedText type="h2" style={styles.title}>
            Video Generation
          </ThemedText>
          <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
            Generate AI videos with Google Veo 3.1
          </ThemedText>
        </View>
        <View style={[styles.lockedBox, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <Feather name="film" size={40} color={theme.textTertiary} />
          <ThemedText type="h3" style={{ marginTop: Spacing.lg, textAlign: "center" }}>
            Creator Plan Required
          </ThemedText>
          <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm, textAlign: "center" }}>
            Upgrade to the Creator plan ($49.99/mo) to unlock AI video generation with Veo 3.1.
          </ThemedText>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing["3xl"],
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      <View style={styles.header}>
        <View style={[styles.iconContainer, { backgroundColor: "#8B5CF6" }]}>
          <Feather name="film" size={28} color="#FFFFFF" />
        </View>
        <ThemedText type="h2" style={styles.title}>
          Create Videos
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
          Generate 4-8 second AI videos with Veo 3.1
        </ThemedText>
        <View style={[styles.badge, { backgroundColor: theme.backgroundSecondary }]}>
          <Feather name="star" size={12} color="#F59E0B" />
          <ThemedText type="small" style={{ color: theme.textSecondary, marginLeft: 4 }}>
            Creator Plan Only
          </ThemedText>
        </View>
      </View>

      <View style={styles.optionsRow}>
        <View style={styles.optionSection}>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
            Aspect Ratio
          </ThemedText>
          <View style={styles.optionButtons}>
            {ASPECT_RATIOS.map((ratio) => (
              <Pressable
                key={ratio.id}
                onPress={() => {
                  setSelectedAspectRatio(ratio.id);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
                style={[
                  styles.optionButton,
                  {
                    backgroundColor: ratio.id === selectedAspectRatio ? "#8B5CF6" : theme.backgroundDefault,
                    borderColor: ratio.id === selectedAspectRatio ? "#8B5CF6" : theme.border,
                  },
                ]}
              >
                <Feather
                  name={ratio.icon}
                  size={14}
                  color={ratio.id === selectedAspectRatio ? "#FFFFFF" : theme.textSecondary}
                />
                <ThemedText
                  type="small"
                  style={{
                    color: ratio.id === selectedAspectRatio ? "#FFFFFF" : theme.text,
                    marginLeft: Spacing.xs,
                  }}
                >
                  {ratio.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.optionSection}>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
            Duration
          </ThemedText>
          <View style={styles.optionButtons}>
            {DURATIONS.map((duration) => (
              <Pressable
                key={duration.id}
                onPress={() => {
                  setSelectedDuration(duration.id);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
                style={[
                  styles.optionButton,
                  {
                    backgroundColor: duration.id === selectedDuration ? "#8B5CF6" : theme.backgroundDefault,
                    borderColor: duration.id === selectedDuration ? "#8B5CF6" : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{
                    color: duration.id === selectedDuration ? "#FFFFFF" : theme.text,
                  }}
                >
                  {duration.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      <View style={[styles.inputContainer, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={prompt}
          onChangeText={setPrompt}
          placeholder="A drone flying through a futuristic city at sunset..."
          placeholderTextColor={theme.textTertiary}
          multiline
          textAlignVertical="top"
          testID="video-prompt-input"
        />
      </View>

      {!isGenerating ? (
        <AnimatedPressable
          onPress={handleGenerate}
          onPressIn={() => {
            if (canGenerate) scale.value = withSpring(0.95, { damping: 15, stiffness: 200 });
          }}
          onPressOut={() => {
            scale.value = withSpring(1, { damping: 15, stiffness: 200 });
          }}
          disabled={!canGenerate}
          style={[
            styles.generateButton,
            { backgroundColor: canGenerate ? "#8B5CF6" : theme.backgroundSecondary },
            animatedStyle,
          ]}
          testID="generate-video-button"
        >
          <Feather name="play" size={20} color={canGenerate ? "#FFFFFF" : theme.textTertiary} />
          <ThemedText
            type="body"
            style={{ color: canGenerate ? "#FFFFFF" : theme.textTertiary, fontWeight: "600", marginLeft: Spacing.sm }}
          >
            Generate Video
          </ThemedText>
        </AnimatedPressable>
      ) : null}

      {isGenerating ? (
        <GeneratingAnimation type="video" prompt={prompt} />
      ) : null}

      {generatedVideoUrl && !isGenerating ? (
        <View style={styles.resultContainer}>
          <View style={[styles.videoPlaceholder, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
            <Feather name="check-circle" size={48} color="#22C55E" />
            <ThemedText type="body" style={{ marginTop: Spacing.md, textAlign: "center" }}>
              Video Generated Successfully!
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.sm, textAlign: "center" }}>
              Video playback coming soon
            </ThemedText>
          </View>
          <Pressable
            onPress={() => {
              setGeneratedVideoUrl(null);
              setPrompt("");
            }}
            style={[styles.actionButton, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
          >
            <Feather name="plus" size={18} color={theme.text} />
            <ThemedText type="small" style={{ marginLeft: Spacing.xs }}>New Video</ThemedText>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.infoBox, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="info" size={16} color={theme.textSecondary} />
        <ThemedText type="small" style={{ color: theme.textSecondary, marginLeft: Spacing.sm, flex: 1 }}>
          Video generation uses 100-250 credits per video and may take 1-2 minutes to complete.
        </ThemedText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  header: {
    alignItems: "center",
    marginBottom: Spacing["2xl"],
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  title: {
    marginBottom: Spacing.sm,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.md,
  },
  optionsRow: {
    flexDirection: "row",
    gap: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  optionSection: {
    flex: 1,
  },
  optionButtons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  optionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  inputContainer: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    minHeight: 120,
    marginBottom: Spacing.lg,
  },
  input: {
    flex: 1,
    padding: Spacing.lg,
    fontSize: 16,
    lineHeight: 24,
    minHeight: 120,
  },
  generateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 52,
    borderRadius: BorderRadius.full,
    marginBottom: Spacing.xl,
  },
  resultContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  videoPlaceholder: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
  },
  lockedBox: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing["2xl"],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginTop: Spacing.xl,
  },
});
