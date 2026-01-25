import React, { useState, useCallback } from "react";
import { View, StyleSheet, TextInput, Pressable, ScrollView, Image, Alert, Platform } from "react-native";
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
import { Paths, File as ExpoFile } from "expo-file-system";
import * as Clipboard from "expo-clipboard";

import { ThemedText } from "@/components/ThemedText";
import { GeneratingAnimation } from "@/components/GeneratingAnimation";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";

interface ImageModel {
  id: string;
  name: string;
  provider: string;
  description: string;
}

const IMAGE_MODELS: ImageModel[] = [
  { id: "google/gemini-2.5-flash-preview-image-generation", name: "Gemini 2.5 Flash", provider: "Google", description: "Fast, high-quality" },
  { id: "black-forest-labs/flux-1.1-pro", name: "FLUX 1.1 Pro", provider: "Black Forest Labs", description: "Artistic images" },
  { id: "black-forest-labs/flux-schnell", name: "FLUX Schnell", provider: "Black Forest Labs", description: "Fast generation" },
  { id: "openai/gpt-image-1", name: "GPT Image 1", provider: "OpenAI", description: "Latest OpenAI" },
  { id: "bytedance/seedream-4.5", name: "Seedream 4.5", provider: "ByteDance", description: "Enhanced editing" },
  { id: "stability/stable-diffusion-3", name: "SD 3", provider: "Stability AI", description: "Open-source" },
];

const ASPECT_RATIOS = [
  { id: "1:1", label: "Square", icon: "square" as const },
  { id: "16:9", label: "Wide", icon: "monitor" as const },
  { id: "9:16", label: "Tall", icon: "smartphone" as const },
  { id: "4:3", label: "Standard", icon: "tablet" as const },
];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function ImageGenerationScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const [prompt, setPrompt] = useState("");
  const [selectedModelIndex, setSelectedModelIndex] = useState(0);
  const [selectedAspectRatio, setSelectedAspectRatio] = useState("1:1");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [showModelPicker, setShowModelPicker] = useState(false);

  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const selectedModel = IMAGE_MODELS[selectedModelIndex];

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || isGenerating) return;

    setIsGenerating(true);
    setGeneratedImage(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const response = await apiRequest("POST", "/api/generate-image", {
        prompt: prompt.trim(),
        model: selectedModel.id,
        aspectRatio: selectedAspectRatio,
      });

      const data = await response.json();

      if (data.imageUrl) {
        setGeneratedImage(data.imageUrl);
      } else if (data.textResponse) {
        Alert.alert("Response", data.textResponse);
      } else {
        Alert.alert("Error", "No image was generated. Try a different prompt.");
      }
    } catch (error) {
      console.error("Image generation error:", error);
      Alert.alert("Error", "Failed to generate image. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  }, [prompt, selectedModel, selectedAspectRatio, isGenerating]);

  const handleSaveImage = useCallback(async () => {
    if (!generatedImage) return;

    try {
      if (Platform.OS === "web") {
        await Clipboard.setStringAsync(generatedImage);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Copied", "Image URL copied to clipboard.");
        return;
      }

      const MediaLibrary = await import("expo-media-library");
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission needed", "Please allow access to save images.");
        return;
      }

      const filename = `axyl-image-${Date.now()}.png`;
      const file = new ExpoFile(Paths.cache, filename);

      if (generatedImage.startsWith("data:image")) {
        const base64Data = generatedImage.split(",")[1];
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        await file.write(bytes);
      } else {
        await ExpoFile.downloadFileAsync(generatedImage, file);
      }
      
      const fileUri = file.uri;

      await MediaLibrary.saveToLibraryAsync(fileUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Saved", "Image saved to your photo library.");
    } catch (error) {
      console.error("Save error:", error);
      Alert.alert("Error", "Failed to save image.");
    }
  }, [generatedImage]);

  const handleSelectModel = useCallback((index: number) => {
    setSelectedModelIndex(index);
    setShowModelPicker(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handleSelectAspectRatio = useCallback((ratioId: string) => {
    setSelectedAspectRatio(ratioId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const toggleModelPicker = useCallback(() => {
    setShowModelPicker(prev => !prev);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const canGenerate = prompt.trim().length > 0 && !isGenerating;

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
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={[styles.iconContainer, { backgroundColor: theme.primaryAccent }]}>
          <Feather name="image" size={28} color="#FFFFFF" />
        </View>
        <ThemedText type="h2" style={styles.title}>
          Create Images
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
          Describe what you want to see
        </ThemedText>
      </View>

      <Pressable
        onPress={toggleModelPicker}
        style={[styles.modelSelector, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
      >
        <View style={styles.modelInfo}>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>Model</ThemedText>
          <ThemedText type="body" style={{ fontWeight: "600" }}>{selectedModel.name}</ThemedText>
          <ThemedText type="small" style={{ color: theme.textTertiary }}>{selectedModel.provider}</ThemedText>
        </View>
        <Feather name={showModelPicker ? "chevron-up" : "chevron-down"} size={20} color={theme.textSecondary} />
      </Pressable>

      {showModelPicker ? (
        <View style={[styles.modelList, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          {IMAGE_MODELS.map((model, index) => (
            <Pressable
              key={model.id}
              onPress={() => handleSelectModel(index)}
              style={[
                styles.modelOption,
                { 
                  backgroundColor: index === selectedModelIndex ? theme.backgroundTertiary : "transparent",
                  borderBottomWidth: index < IMAGE_MODELS.length - 1 ? 1 : 0,
                  borderBottomColor: theme.border,
                },
              ]}
            >
              <View style={styles.modelOptionText}>
                <ThemedText type="body" style={{ fontWeight: "500" }}>{model.name}</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  {model.provider} - {model.description}
                </ThemedText>
              </View>
              {index === selectedModelIndex ? (
                <Feather name="check" size={18} color={theme.primaryAccent} />
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.aspectRatioSection}>
        <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
          Aspect Ratio
        </ThemedText>
        <View style={styles.aspectRatioOptions}>
          {ASPECT_RATIOS.map((ratio) => {
            const isSelected = ratio.id === selectedAspectRatio;
            return (
              <Pressable
                key={ratio.id}
                onPress={() => handleSelectAspectRatio(ratio.id)}
                style={[
                  styles.aspectRatioButton,
                  {
                    backgroundColor: isSelected ? theme.primaryAccent : theme.backgroundSecondary,
                    borderColor: isSelected ? theme.primaryAccent : theme.border,
                  },
                ]}
              >
                <Feather
                  name={ratio.icon}
                  size={16}
                  color={isSelected ? "#FFFFFF" : theme.textSecondary}
                />
                <ThemedText
                  type="small"
                  style={{
                    color: isSelected ? "#FFFFFF" : theme.text,
                    marginLeft: Spacing.xs,
                  }}
                >
                  {ratio.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.inputContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={prompt}
          onChangeText={setPrompt}
          placeholder="A futuristic city at sunset..."
          placeholderTextColor={theme.textTertiary}
          multiline
          textAlignVertical="top"
          testID="image-prompt-input"
        />
      </View>

      {isGenerating ? (
        <GeneratingAnimation type="image" prompt={prompt} />
      ) : (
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
            { backgroundColor: canGenerate ? theme.primaryAccent : theme.backgroundSecondary },
            animatedStyle,
          ]}
          testID="generate-image-button"
        >
          <Feather name="zap" size={20} color={canGenerate ? "#FFFFFF" : theme.textTertiary} />
          <ThemedText
            type="body"
            style={{ color: canGenerate ? "#FFFFFF" : theme.textTertiary, fontWeight: "600", marginLeft: Spacing.sm }}
          >
            Generate Image
          </ThemedText>
        </AnimatedPressable>
      )}

      {generatedImage && !isGenerating ? (
        <View style={styles.resultContainer}>
          <Image
            source={{ uri: generatedImage }}
            style={[styles.generatedImage, { borderColor: theme.border }]}
            resizeMode="contain"
          />
          <View style={styles.imageActions}>
            <Pressable
              onPress={handleSaveImage}
              style={[styles.actionButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="download" size={18} color={theme.text} />
              <ThemedText type="small" style={{ marginLeft: Spacing.xs }}>Save</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => setGeneratedImage(null)}
              style={[styles.actionButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="x" size={18} color={theme.text} />
              <ThemedText type="small" style={{ marginLeft: Spacing.xs }}>Clear</ThemedText>
            </Pressable>
          </View>
        </View>
      ) : null}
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
  modelSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  modelInfo: {
    gap: 2,
  },
  modelList: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.lg,
    overflow: "hidden",
  },
  modelOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
  },
  modelOptionText: {
    flex: 1,
    gap: 2,
  },
  aspectRatioSection: {
    marginBottom: Spacing.lg,
  },
  aspectRatioOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  aspectRatioButton: {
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
  },
  generatedImage: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  imageActions: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
});
