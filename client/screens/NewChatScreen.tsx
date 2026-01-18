import React, { useState } from "react";
import { View, StyleSheet, TextInput, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { ModelSelector } from "@/components/ModelSelector";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useCreateConversation, useSendMessage } from "@/hooks/useConversations";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const QUICK_PROMPTS = [
  "Explain a concept to me",
  "Help me write code",
  "Brainstorm ideas",
  "Summarize text",
  "Translate something",
];

export default function NewChatScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [message, setMessage] = useState("");
  const [selectedModel, setSelectedModel] = useState("meta-llama/llama-3.3-70b-instruct");
  const [isCreating, setIsCreating] = useState(false);

  const createConversation = useCreateConversation();
  const sendMessage = useSendMessage();

  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleStartChat = async () => {
    if (!message.trim() || isCreating) return;
    
    setIsCreating(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const conversation = await createConversation.mutateAsync({
        title: message.trim().slice(0, 50) + (message.length > 50 ? "..." : ""),
        model: selectedModel,
      });

      await sendMessage.mutateAsync({
        conversationId: conversation.id,
        content: message.trim(),
        model: selectedModel,
      });

      navigation.navigate("Chat", { conversationId: conversation.id });
      setMessage("");
    } catch (error) {
      Alert.alert("Error", "Failed to start conversation. Please try again.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMessage(prompt + " ");
  };

  const canSend = message.trim().length > 0 && !isCreating;

  return (
    <KeyboardAwareScrollViewCompat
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
        <ThemedText type="h2">New Chat</ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
          Start a conversation with AI
        </ThemedText>
      </View>

      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          SELECT MODEL
        </ThemedText>
        <ModelSelector selectedModel={selectedModel} onSelectModel={setSelectedModel} />
      </View>

      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          QUICK PROMPTS
        </ThemedText>
        <View style={styles.promptsContainer}>
          {QUICK_PROMPTS.map((prompt) => (
            <Pressable
              key={prompt}
              onPress={() => handleQuickPrompt(prompt)}
              style={[styles.promptChip, { backgroundColor: theme.backgroundDefault }]}
            >
              <ThemedText type="small">{prompt}</ThemedText>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          YOUR MESSAGE
        </ThemedText>
        <View style={[styles.inputContainer, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={message}
            onChangeText={setMessage}
            placeholder="Ask me anything..."
            placeholderTextColor={theme.textSecondary}
            multiline
            textAlignVertical="top"
            testID="new-chat-input"
          />
        </View>
      </View>

      <AnimatedPressable
        onPress={handleStartChat}
        onPressIn={() => {
          if (canSend) scale.value = withSpring(0.95, { damping: 15, stiffness: 150 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 15, stiffness: 150 });
        }}
        disabled={!canSend}
        style={[
          styles.sendButton,
          { backgroundColor: canSend ? theme.link : theme.backgroundSecondary },
          animatedStyle,
        ]}
        testID="start-chat-button"
      >
        <Feather name="send" size={20} color={canSend ? "#FFFFFF" : theme.textSecondary} />
        <ThemedText
          type="body"
          style={{ color: canSend ? "#FFFFFF" : theme.textSecondary, fontWeight: "600", marginLeft: Spacing.sm }}
        >
          {isCreating ? "Starting..." : "Start Chat"}
        </ThemedText>
      </AnimatedPressable>
    </KeyboardAwareScrollViewCompat>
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
    marginBottom: Spacing["2xl"],
  },
  section: {
    marginBottom: Spacing.xl,
  },
  sectionLabel: {
    fontWeight: "600",
    marginBottom: Spacing.sm,
    letterSpacing: 0.5,
  },
  promptsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  promptChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  inputContainer: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    minHeight: 120,
  },
  input: {
    flex: 1,
    padding: Spacing.lg,
    fontSize: 16,
    lineHeight: 24,
    minHeight: 120,
  },
  sendButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 56,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.lg,
  },
});
