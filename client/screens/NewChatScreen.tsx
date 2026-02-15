import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Alert, Pressable, Platform, Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useCreateConversation, useSendMessage } from "@/hooks/useConversations";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function NewChatScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [message, setMessage] = useState("");
  const [attachedFile, setAttachedFile] = useState<{ name: string; uri: string } | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const createConversation = useCreateConversation();
  const sendMessage = useSendMessage();

  const scale = useSharedValue(1);
  const greetingOpacity = useSharedValue(1);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      greetingOpacity.value = withTiming(0, { duration: 200 });
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      greetingOpacity.value = withTiming(1, { duration: 200 });
    });
    return () => { showSub.remove(); hideSub.remove(); };
  }, [greetingOpacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const greetingAnimStyle = useAnimatedStyle(() => ({
    opacity: greetingOpacity.value,
  }));

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        setAttachedFile({
          name: result.assets[0].name,
          uri: result.assets[0].uri,
        });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (error) {
      console.error("File picker error:", error);
    }
  };

  const handleRemoveFile = () => {
    setAttachedFile(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleStartChat = async () => {
    if (!message.trim() || isCreating) return;
    
    setIsCreating(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const defaultModel = "meta-llama/llama-3.3-70b-instruct";
      const messageContent = attachedFile 
        ? `[Attached: ${attachedFile.name}]\n\n${message.trim()}`
        : message.trim();

      const conversation = await createConversation.mutateAsync({
        title: message.trim().slice(0, 50) + (message.length > 50 ? "..." : ""),
        model: defaultModel,
      });

      setMessage("");
      setAttachedFile(null);
      setIsCreating(false);

      navigation.navigate("Chat", { 
        conversationId: conversation.id, 
        initialMessage: messageContent,
      } as any);
    } catch (error) {
      Alert.alert("Error", "Failed to start conversation. Please try again.");
      setIsCreating(false);
    }
  };

  const canSend = message.trim().length > 0 && !isCreating;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <Animated.View style={[styles.content, { paddingTop: headerHeight + Spacing["3xl"] }, greetingAnimStyle]}>
        <View style={styles.greeting}>
          <ThemedText type="body" style={[styles.greetingHi, { color: theme.textSecondary }]}>
            Hi there
          </ThemedText>
          <ThemedText type="h1" style={styles.greetingQuestion}>
            Where should we start?
          </ThemedText>
          <Pressable
            style={[styles.localModelsCta, { borderColor: theme.localIndicator }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              navigation.navigate("LocalModels");
            }}
            testID="new-chat-go-local-models"
          >
            <Feather name="download-cloud" size={14} color={theme.localIndicator} />
            <ThemedText type="small" style={{ color: theme.localIndicator, marginLeft: Spacing.xs }}>
              download & run local model
            </ThemedText>
          </Pressable>
        </View>
      </Animated.View>

      <View style={[styles.inputArea, { paddingBottom: tabBarHeight + Spacing.md }]}>
        {attachedFile ? (
          <View style={[styles.attachmentBadge, { backgroundColor: theme.backgroundSecondary }]}>
            <Feather name="file" size={14} color={theme.textSecondary} />
            <ThemedText type="small" style={styles.attachmentName} numberOfLines={1}>
              {attachedFile.name}
            </ThemedText>
            <Pressable onPress={handleRemoveFile} hitSlop={8}>
              <Feather name="x" size={14} color={theme.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.inputRow, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
          <Pressable 
            onPress={handlePickFile} 
            style={styles.attachButton}
            hitSlop={8}
          >
            <Feather name="plus" size={22} color={theme.textSecondary} />
          </Pressable>

          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={message}
            onChangeText={setMessage}
            placeholder="Ask Jarvis"
            placeholderTextColor={theme.textTertiary}
            multiline
            textAlignVertical="center"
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
            <Feather name="arrow-up" size={18} color={canSend ? "#FFFFFF" : theme.textTertiary} />
          </AnimatedPressable>
        </View>
      </View>
    </KeyboardAvoidingView>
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
  greeting: {
    marginTop: Spacing["2xl"],
  },
  greetingHi: {
    fontSize: 18,
    marginBottom: Spacing.xs,
  },
  greetingQuestion: {
    fontSize: 28,
    fontWeight: "600",
    lineHeight: 36,
  },
  localModelsCta: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.lg,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    alignSelf: "flex-start",
  },
  inputArea: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  attachmentBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  attachmentName: {
    maxWidth: 200,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    minHeight: 48,
  },
  attachButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    maxHeight: 100,
    paddingVertical: Platform.OS === "ios" ? Spacing.sm : Spacing.xs,
  },
  sendButton: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
