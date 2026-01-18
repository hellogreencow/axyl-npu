import React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, Fonts } from "@/constants/theme";
import type { Message } from "@/types/chat";

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const { theme, isDark } = useTheme();
  const isUser = message.role === "user";

  const handleCopy = async () => {
    await Clipboard.setStringAsync(message.content);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const bubbleStyle = isUser
    ? { backgroundColor: theme.userBubble }
    : { backgroundColor: theme.assistantBubble, borderWidth: isDark ? 0 : 1, borderColor: theme.border };

  const textColor = isUser ? "#FFFFFF" : theme.text;

  const renderContent = () => {
    const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(message.content)) !== null) {
      if (match.index > lastIndex) {
        parts.push(
          <ThemedText key={`text-${lastIndex}`} style={[styles.messageText, { color: textColor }]}>
            {message.content.slice(lastIndex, match.index)}
          </ThemedText>
        );
      }

      const code = match[2];
      parts.push(
        <View key={`code-${match.index}`} style={[styles.codeBlock, { backgroundColor: isDark ? "#0D1117" : "#F6F8FA" }]}>
          <ThemedText style={[styles.codeText, { color: isDark ? "#E6EDF3" : "#24292F", fontFamily: Fonts.mono }]}>
            {code.trim()}
          </ThemedText>
        </View>
      );

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < message.content.length) {
      parts.push(
        <ThemedText key={`text-${lastIndex}`} style={[styles.messageText, { color: textColor }]}>
          {message.content.slice(lastIndex)}
        </ThemedText>
      );
    }

    return parts.length > 0 ? parts : (
      <ThemedText style={[styles.messageText, { color: textColor }]}>
        {message.content}
      </ThemedText>
    );
  };

  return (
    <View style={[styles.container, isUser ? styles.userContainer : styles.assistantContainer]}>
      <View style={[styles.bubble, bubbleStyle, isUser ? styles.userBubble : styles.assistantBubble]}>
        {renderContent()}
      </View>
      {!isUser ? (
        <Pressable onPress={handleCopy} style={styles.copyButton} hitSlop={8} testID={`copy-message-${message.id}`}>
          <Feather name="copy" size={14} color={theme.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  userContainer: {
    justifyContent: "flex-end",
  },
  assistantContainer: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "80%",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  userBubble: {
    borderBottomRightRadius: Spacing.xs,
  },
  assistantBubble: {
    borderBottomLeftRadius: Spacing.xs,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 24,
  },
  codeBlock: {
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    marginVertical: Spacing.sm,
    overflow: "hidden",
  },
  codeText: {
    fontSize: 14,
    lineHeight: 20,
  },
  copyButton: {
    padding: Spacing.xs,
    marginLeft: Spacing.xs,
    alignSelf: "flex-end",
  },
});
