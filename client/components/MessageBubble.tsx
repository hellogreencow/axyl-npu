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

  const renderContent = () => {
    const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(message.content)) !== null) {
      if (match.index > lastIndex) {
        const textBefore = message.content.slice(lastIndex, match.index);
        parts.push(
          <ThemedText key={`text-${lastIndex}`} style={styles.messageText}>
            {textBefore}
          </ThemedText>
        );
      }

      const language = match[1] || "";
      const code = match[2];
      parts.push(
        <View key={`code-${match.index}`} style={[styles.codeBlock, { backgroundColor: isDark ? "#1E1E1E" : "#F6F8FA" }]}>
          {language ? (
            <View style={[styles.codeHeader, { borderBottomColor: isDark ? "#333" : "#E1E4E8" }]}>
              <ThemedText style={[styles.codeLanguage, { color: theme.textSecondary }]}>
                {language}
              </ThemedText>
              <Pressable onPress={() => Clipboard.setStringAsync(code.trim())} hitSlop={8}>
                <Feather name="copy" size={14} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}
          <ThemedText style={[styles.codeText, { color: isDark ? "#E6EDF3" : "#24292F", fontFamily: Fonts.mono }]}>
            {code.trim()}
          </ThemedText>
        </View>
      );

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < message.content.length) {
      parts.push(
        <ThemedText key={`text-${lastIndex}`} style={styles.messageText}>
          {message.content.slice(lastIndex)}
        </ThemedText>
      );
    }

    return parts.length > 0 ? parts : (
      <ThemedText style={styles.messageText}>
        {message.content}
      </ThemedText>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isUser ? "transparent" : theme.assistantBubble }]}>
      <View style={styles.innerContainer}>
        <View style={[styles.avatar, { backgroundColor: isUser ? theme.primaryAccent : theme.backgroundSecondary }]}>
          <Feather 
            name={isUser ? "user" : "cpu"} 
            size={16} 
            color={isUser ? "#FFFFFF" : theme.text} 
          />
        </View>
        <View style={styles.content}>
          <ThemedText type="small" style={[styles.roleName, { color: theme.textSecondary }]}>
            {isUser ? "You" : "Jarvis"}
          </ThemedText>
          <View style={styles.messageContent}>
            {renderContent()}
          </View>
          {!isUser ? (
            <View style={styles.actions}>
              <Pressable 
                onPress={handleCopy} 
                style={[styles.actionButton, { backgroundColor: theme.backgroundSecondary }]}
                hitSlop={8} 
                testID={`copy-message-${message.id}`}
              >
                <Feather name="copy" size={14} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  innerContainer: {
    flexDirection: "row",
    maxWidth: 800,
    alignSelf: "center",
    width: "100%",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
    flexShrink: 0,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  roleName: {
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  messageContent: {
    gap: Spacing.sm,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 26,
  },
  codeBlock: {
    borderRadius: BorderRadius.sm,
    marginVertical: Spacing.sm,
    overflow: "hidden",
  },
  codeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  codeLanguage: {
    fontSize: 12,
    fontWeight: "500",
  },
  codeText: {
    fontSize: 14,
    lineHeight: 22,
    padding: Spacing.md,
  },
  actions: {
    flexDirection: "row",
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  actionButton: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.xs,
  },
});
