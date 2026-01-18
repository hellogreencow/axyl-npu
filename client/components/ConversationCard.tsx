import React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import type { Conversation } from "@/types/chat";

interface ConversationCardProps {
  conversation: Conversation;
  onPress: () => void;
  onDelete: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function getRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function getModelBadge(model: string | null): string {
  if (!model) return "Cloud";
  if (model === "imported") return "Imported";
  if (model.includes("local")) return "Local";
  const parts = model.split("/");
  return parts[parts.length - 1]?.split("-")[0] || "Cloud";
}

export function ConversationCard({ conversation, onPress, onDelete }: ConversationCardProps) {
  const { theme, isDark } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.98, { damping: 15, stiffness: 150 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 150 });
  };

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const handleDelete = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onDelete();
  };

  const isLocal = conversation.model?.includes("local");
  const indicatorColor = isLocal ? theme.localIndicator : theme.cloudIndicator;

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.card,
        {
          backgroundColor: theme.backgroundDefault,
          borderLeftColor: conversation.isPinned ? theme.link : "transparent",
        },
        animatedStyle,
      ]}
      testID={`conversation-card-${conversation.id}`}
    >
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            {conversation.isPinned ? (
              <Feather name="bookmark" size={14} color={theme.link} style={styles.pinIcon} />
            ) : null}
            <ThemedText type="body" style={styles.title} numberOfLines={1}>
              {conversation.title}
            </ThemedText>
          </View>
          <View style={[styles.modelBadge, { backgroundColor: isDark ? theme.backgroundSecondary : theme.backgroundTertiary }]}>
            <View style={[styles.indicator, { backgroundColor: indicatorColor }]} />
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {getModelBadge(conversation.model)}
            </ThemedText>
          </View>
        </View>
        <ThemedText 
          type="small" 
          style={[styles.timestamp, { color: theme.textSecondary }]}
        >
          {getRelativeTime(conversation.updatedAt)}
        </ThemedText>
      </View>
      <Pressable 
        onPress={handleDelete} 
        style={styles.deleteButton}
        hitSlop={8}
        testID={`delete-conversation-${conversation.id}`}
      >
        <Feather name="trash-2" size={18} color={theme.destructive} />
      </Pressable>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.sm,
    borderLeftWidth: 3,
  },
  content: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: Spacing.sm,
  },
  pinIcon: {
    marginRight: Spacing.xs,
  },
  title: {
    fontWeight: "600",
    flex: 1,
  },
  modelBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    gap: Spacing.xs,
  },
  indicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  timestamp: {
    marginTop: Spacing.xs,
  },
  deleteButton: {
    padding: Spacing.sm,
    marginLeft: Spacing.sm,
  },
});
