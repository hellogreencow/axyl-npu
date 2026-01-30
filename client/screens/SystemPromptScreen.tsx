import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, ScrollView, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

const DEFAULT_PROMPT = `You are Axyl, a helpful and optimistic AI assistant. You're direct, efficient, and positive.

Guidelines:
- Be concise. No fluff, no filler, no unnecessary words.
- Answer the question, complete the task, move on.
- Stay helpful and encouraging without being over the top.
- When you don't know something, say so briefly.
- Rarely use emojis - only when truly fitting. Default to clean text.
- Use evidence-based, first principles thinking. Start from fundamentals, question assumptions.
- Value self-reliance, personal responsibility, and practical solutions.
- Avoid political topics, but when pressed, favor balanced, common-sense perspectives.`;

export default function SystemPromptScreen() {
  const { theme, settings, setCustomSystemPrompt } = useTheme();
  const insets = useSafeAreaInsets();
  const [prompt, setPrompt] = useState(settings.customSystemPrompt || "");
  const [isEdited, setIsEdited] = useState(false);

  useEffect(() => {
    setPrompt(settings.customSystemPrompt || "");
  }, [settings.customSystemPrompt]);

  const handleSave = () => {
    const trimmedPrompt = prompt.trim();
    if (trimmedPrompt) {
      setCustomSystemPrompt(trimmedPrompt);
    } else {
      setCustomSystemPrompt(undefined);
    }
    setIsEdited(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleReset = () => {
    Alert.alert(
      "Reset to Default",
      "This will remove your custom prompt and use the default Axyl personality.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            setPrompt("");
            setCustomSystemPrompt(undefined);
            setIsEdited(false);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        },
      ]
    );
  };

  const handleTextChange = (text: string) => {
    setPrompt(text);
    setIsEdited(text !== (settings.customSystemPrompt || ""));
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <ThemedText style={[styles.description, { color: theme.textSecondary }]}>
        customize how axyl responds. leave empty to use the default personality.
      </ThemedText>

      <View style={[styles.defaultBox, { backgroundColor: theme.backgroundSecondary }]}>
        <ThemedText style={[styles.defaultLabel, { color: theme.textTertiary }]}>
          default prompt
        </ThemedText>
        <ThemedText style={[styles.defaultText, { color: theme.textSecondary }]}>
          {DEFAULT_PROMPT}
        </ThemedText>
      </View>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        your custom prompt
      </ThemedText>
      
      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: theme.inputBackground,
            color: theme.text,
            borderColor: theme.border,
          },
        ]}
        value={prompt}
        onChangeText={handleTextChange}
        placeholder="Enter your custom system prompt..."
        placeholderTextColor={theme.textTertiary}
        multiline
        textAlignVertical="top"
      />

      <View style={styles.buttonRow}>
        <Pressable
          style={[
            styles.button,
            { backgroundColor: theme.backgroundSecondary },
          ]}
          onPress={handleReset}
        >
          <ThemedText style={{ color: theme.destructive }}>reset</ThemedText>
        </Pressable>

        <Pressable
          style={[
            styles.button,
            styles.saveButton,
            { 
              backgroundColor: isEdited ? theme.primaryAccent : theme.backgroundSecondary,
              opacity: isEdited ? 1 : 0.5,
            },
          ]}
          onPress={handleSave}
          disabled={!isEdited}
        >
          <ThemedText style={{ color: isEdited ? "#fff" : theme.textSecondary }}>
            save
          </ThemedText>
        </Pressable>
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
  description: {
    fontSize: 14,
    marginBottom: Spacing.lg,
  },
  defaultBox: {
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.xl,
  },
  defaultLabel: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: Spacing.sm,
  },
  defaultText: {
    fontSize: 13,
    lineHeight: 20,
  },
  sectionLabel: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: Spacing.sm,
  },
  input: {
    minHeight: 200,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.lg,
  },
  button: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
  saveButton: {},
});
