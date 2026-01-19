import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface AttachedFile {
  name: string;
  uri: string;
}

interface ChatInputProps {
  onSend: (message: string, attachedFile?: AttachedFile) => void;
  isLoading?: boolean;
  placeholder?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ChatInput({ onSend, isLoading = false, placeholder = "Ask Jarvis" }: ChatInputProps) {
  const { theme } = useTheme();
  const [message, setMessage] = useState("");
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const scale = useSharedValue(1);

  const canSend = message.trim().length > 0 && !isLoading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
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

  const handleSend = () => {
    if (!canSend) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSend(message.trim(), attachedFile || undefined);
    setMessage("");
    setAttachedFile(null);
  };

  const handlePressIn = () => {
    if (canSend) {
      scale.value = withSpring(0.92, { damping: 15, stiffness: 200 });
    }
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <View style={styles.inputWrapper}>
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

        <View style={[styles.inputContainer, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
          <Pressable onPress={handlePickFile} style={styles.attachButton} hitSlop={8}>
            <Feather name="plus" size={22} color={theme.textSecondary} />
          </Pressable>

          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={message}
            onChangeText={setMessage}
            placeholder={placeholder}
            placeholderTextColor={theme.textTertiary}
            multiline
            maxLength={4000}
            editable={!isLoading}
            testID="chat-input"
          />

          <AnimatedPressable
            onPress={handleSend}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={!canSend}
            style={[
              styles.sendButton,
              { backgroundColor: canSend ? theme.primaryAccent : theme.backgroundSecondary },
              animatedStyle,
            ]}
            testID="send-button"
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Feather 
                name="arrow-up" 
                size={18} 
                color={canSend ? "#FFFFFF" : theme.textTertiary} 
              />
            )}
          </AnimatedPressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  inputWrapper: {
    maxWidth: 800,
    alignSelf: "center",
    width: "100%",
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
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Platform.OS === "ios" ? Spacing.xs : 2,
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
    maxHeight: 120,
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
