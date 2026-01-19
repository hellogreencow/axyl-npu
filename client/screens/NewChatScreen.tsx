import React, { useState } from "react";
import { View, StyleSheet, TextInput, Alert, Pressable } from "react-native";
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

const SUGGESTIONS = [
  { icon: "edit-3" as const, text: "Help me write something" },
  { icon: "code" as const, text: "Write some code" },
  { icon: "zap" as const, text: "Brainstorm ideas" },
  { icon: "book-open" as const, text: "Explain a concept" },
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

  const handleSuggestion = (text: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMessage(text);
  };

  const canSend = message.trim().length > 0 && !isCreating;

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing["3xl"],
          paddingBottom: tabBarHeight + Spacing["3xl"],
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      <View style={styles.hero}>
        <View style={[styles.logoContainer, { backgroundColor: theme.primaryAccent }]}>
          <Feather name="cpu" size={28} color="#FFFFFF" />
        </View>
        <ThemedText type="h2" style={styles.heroTitle}>
          How can I help you today?
        </ThemedText>
      </View>

      <View style={styles.suggestionsGrid}>
        {SUGGESTIONS.map((suggestion) => (
          <Pressable
            key={suggestion.text}
            onPress={() => handleSuggestion(suggestion.text)}
            style={[styles.suggestionCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
          >
            <Feather name={suggestion.icon} size={18} color={theme.textSecondary} style={styles.suggestionIcon} />
            <ThemedText type="body" style={styles.suggestionText} numberOfLines={2}>
              {suggestion.text}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={styles.modelSection}>
        <ModelSelector selectedModel={selectedModel} onSelectModel={setSelectedModel} />
      </View>

      <View style={[styles.inputSection, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={message}
          onChangeText={setMessage}
          placeholder="Message Jarvis..."
          placeholderTextColor={theme.textTertiary}
          multiline
          textAlignVertical="top"
          testID="new-chat-input"
        />
        <AnimatedPressable
          onPress={handleStartChat}
          onPressIn={() => {
            if (canSend) scale.value = withSpring(0.92, { damping: 15, stiffness: 200 });
          }}
          onPressOut={() => {
            scale.value = withSpring(1, { damping: 15, stiffness: 200 });
          }}
          disabled={!canSend}
          style={[
            styles.sendButton,
            { backgroundColor: canSend ? theme.primaryAccent : theme.backgroundSecondary },
            animatedStyle,
          ]}
          testID="start-chat-button"
        >
          <Feather name="arrow-up" size={20} color={canSend ? "#FFFFFF" : theme.textTertiary} />
        </AnimatedPressable>
      </View>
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
  hero: {
    alignItems: "center",
    marginBottom: Spacing["3xl"],
  },
  logoContainer: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  heroTitle: {
    textAlign: "center",
  },
  suggestionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing["2xl"],
  },
  suggestionCard: {
    width: "48%",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    minHeight: 80,
  },
  suggestionIcon: {
    marginBottom: Spacing.sm,
  },
  suggestionText: {
    fontSize: 14,
    lineHeight: 20,
  },
  modelSection: {
    marginBottom: Spacing.lg,
  },
  inputSection: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.sm,
    minHeight: 100,
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 24,
    maxHeight: 120,
    paddingVertical: Spacing.sm,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.sm,
  },
});
