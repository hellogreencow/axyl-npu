import React from "react";
import { View, StyleSheet, FlatList, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing } from "@/constants/theme";
import { apiRequest, getApiUrl } from "@/lib/query-client";

interface Memory {
  id: number;
  content: string;
  category: string | null;
  strength: number;
  source: string;
  tags: string | null;
  relatedIds: string | null;
  createdAt: string;
  updatedAt: string;
}

export function MemoryScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;

  const { data: memories = [], isLoading } = useQuery<Memory[]>({
    queryKey: ["/api/memories", { userId }],
    queryFn: async () => {
      if (!userId) return [];
      const res = await fetch(`${getApiUrl()}/api/memories?userId=${userId}`);
      if (!res.ok) throw new Error("Failed to fetch memories");
      return res.json();
    },
    enabled: !!userId,
  });

  const deleteMemoryMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/memories/${id}?userId=${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memories"] });
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: async () => {
      for (const memory of memories) {
        await apiRequest("DELETE", `/api/memories/${memory.id}?userId=${userId}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memories"] });
    },
  });

  const handleDeleteMemory = async (memory: Memory) => {
    Alert.alert(
      "Delete Memory",
      "Are you sure you want to delete this memory?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            deleteMemoryMutation.mutate(memory.id);
          },
        },
      ]
    );
  };

  const handleClearAll = () => {
    Alert.alert(
      "Clear All Memories",
      "This will permanently delete all stored memories. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All",
          style: "destructive",
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            clearAllMutation.mutate();
          },
        },
      ]
    );
  };

  const getCategorySymbol = (category: string | null): string => {
    switch (category) {
      case "personality": return "~";
      case "preference": return "*";
      case "user_preference": return "*";
      case "fact": return "!";
      case "relationship": return "&";
      case "skill": return "#";
      case "goal": return ">";
      case "interest": return "+";
      case "context": return "?";
      case "opinion": return "^";
      default: return "-";
    }
  };

  const getCategoryColor = (category: string | null) => {
    switch (category) {
      case "personality": return theme.primaryAccent;
      case "preference": 
      case "user_preference": return theme.destructive;
      case "fact": return theme.infoText;
      case "relationship": return "#E879F9";
      case "skill": return "#34D399";
      case "goal": return "#FBBF24";
      case "interest": return "#60A5FA";
      case "context": return theme.textSecondary;
      case "opinion": return "#FB923C";
      default: return theme.textTertiary;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const getCategoryLabel = (category: string | null) => {
    switch (category) {
      case "personality": return "personality";
      case "preference":
      case "user_preference": return "preference";
      case "fact": return "fact";
      case "relationship": return "relationship";
      case "skill": return "skill";
      case "goal": return "goal";
      case "interest": return "interest";
      case "context": return "context";
      case "opinion": return "opinion";
      default: return category || "general";
    }
  };

  const getStrengthDots = (strength: number): string => {
    const capped = Math.min(strength, 5);
    return "|".repeat(capped);
  };

  const getSourceLabel = (source: string): string => {
    switch (source) {
      case "extracted": return "auto";
      case "manual": return "manual";
      case "consolidated": return "merged";
      case "imported": return "imported";
      default: return source;
    }
  };

  const stats = {
    total: memories.length,
    totalStrength: memories.reduce((sum, m) => sum + (m.strength || 1), 0),
    byCategory: memories.reduce((acc, m) => {
      const cat = m.category || "general";
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {} as Record<string, number>),
  };

  const renderMemory = ({ item }: { item: Memory }) => {
    const categoryColor = getCategoryColor(item.category);
    const tags = item.tags ? JSON.parse(item.tags) as string[] : [];
    
    return (
      <View style={styles.memoryRow}>
        <ThemedText style={[styles.memorySymbol, { color: categoryColor }]}>
          {getCategorySymbol(item.category)}
        </ThemedText>
        <View style={styles.memoryContent}>
          <View style={styles.memoryMeta}>
            <ThemedText style={{ color: categoryColor, fontSize: 11 }}>
              {getCategoryLabel(item.category)}
            </ThemedText>
            <ThemedText style={{ color: theme.primaryAccent, fontSize: 10, letterSpacing: 1 }}>
              {getStrengthDots(item.strength)}
            </ThemedText>
            <ThemedText style={{ color: theme.textTertiary, fontSize: 10 }}>
              {getSourceLabel(item.source)}
            </ThemedText>
            <ThemedText style={{ color: theme.textTertiary, fontSize: 11 }}>
              {formatDate(item.updatedAt || item.createdAt)}
            </ThemedText>
            <Pressable onPress={() => handleDeleteMemory(item)} hitSlop={8}>
              <ThemedText style={{ color: theme.textTertiary, fontSize: 11 }}>[x]</ThemedText>
            </Pressable>
          </View>
          <ThemedText style={{ marginTop: 2 }} numberOfLines={3}>
            {item.content}
          </ThemedText>
          {tags.length > 0 ? (
            <View style={styles.tagsRow}>
              {tags.slice(0, 4).map((tag, i) => (
                <ThemedText key={i} style={{ color: theme.textTertiary, fontSize: 10 }}>
                  #{tag}
                </ThemedText>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        data={memories}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderMemory}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: headerHeight + Spacing.lg,
            paddingBottom: insets.bottom + Spacing["3xl"],
          },
        ]}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <ThemedText style={{ color: theme.textSecondary, fontSize: 12 }}>
                // memory
              </ThemedText>
              <ThemedText style={{ color: theme.textTertiary, fontSize: 12, marginTop: Spacing.xs }}>
                // things i remember about you
              </ThemedText>
            </View>

            {memories.length > 0 ? (
              <View style={styles.statsRow}>
                <ThemedText style={{ color: theme.textSecondary, fontSize: 12 }}>
                  {stats.total} memories
                </ThemedText>
                <ThemedText style={{ color: theme.textTertiary, fontSize: 12 }}>|</ThemedText>
                <ThemedText style={{ color: theme.primaryAccent, fontSize: 12 }}>
                  strength: {stats.totalStrength}
                </ThemedText>
              </View>
            ) : null}

            {memories.length > 0 ? (
              <View style={styles.clearSection}>
                <Pressable onPress={handleClearAll}>
                  <ThemedText style={{ color: theme.destructive, fontSize: 12 }}>
                    [clear all]
                  </ThemedText>
                </Pressable>
              </View>
            ) : null}

            {memories.length > 0 ? (
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
            ) : null}
          </>
        }
        ListEmptyComponent={
          isLoading ? (
            <ThemedText style={{ color: theme.textTertiary }}>
              loading...
            </ThemedText>
          ) : (
            <View style={styles.emptyState}>
              <ThemedText style={{ color: theme.textTertiary }}>
                // no memories yet
              </ThemedText>
              <ThemedText style={{ color: theme.textTertiary, fontSize: 12, marginTop: Spacing.xs }}>
                // axyl continuously learns from every conversation
              </ThemedText>
              <ThemedText style={{ color: theme.textTertiary, fontSize: 12 }}>
                // memories evolve, strengthen, and consolidate over time
              </ThemedText>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.screenPadding,
  },
  header: {
    marginBottom: Spacing.md,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  clearSection: {
    marginBottom: Spacing.md,
  },
  divider: {
    height: 1,
    marginBottom: Spacing.md,
  },
  memoryRow: {
    flexDirection: "row",
    paddingVertical: Spacing.sm,
  },
  memorySymbol: {
    width: 20,
    fontSize: 14,
  },
  memoryContent: {
    flex: 1,
  },
  memoryMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  emptyState: {
    paddingVertical: Spacing.lg,
  },
  tagsRow: {
    flexDirection: "row" as const,
    gap: Spacing.xs,
    marginTop: 3,
    flexWrap: "wrap" as const,
  },
});
