import React from "react";
import { View, StyleSheet, FlatList, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";

interface Memory {
  id: number;
  content: string;
  category: string | null;
  createdAt: string;
}

export function MemoryScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const queryClient = useQueryClient();

  const { data: memories = [], isLoading } = useQuery<Memory[]>({
    queryKey: ["/api/memories"],
  });

  const deleteMemoryMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/memories/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/memories"] });
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: async () => {
      for (const memory of memories) {
        await apiRequest("DELETE", `/api/memories/${memory.id}`);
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

  const getCategoryIcon = (category: string | null): keyof typeof Feather.glyphMap => {
    switch (category) {
      case "user_preference":
        return "heart";
      case "fact":
        return "info";
      case "context":
        return "message-circle";
      default:
        return "database";
    }
  };

  const getCategoryColor = (category: string | null) => {
    switch (category) {
      case "user_preference":
        return theme.destructive;
      case "fact":
        return theme.infoText;
      case "context":
        return theme.primaryAccent;
      default:
        return theme.textSecondary;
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
      case "user_preference":
        return "preference";
      case "fact":
        return "fact";
      case "context":
        return "context";
      default:
        return category || "general";
    }
  };

  const stats = {
    total: memories.length,
    byCategory: memories.reduce((acc, m) => {
      const cat = m.category || "general";
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {} as Record<string, number>),
  };

  const renderMemory = ({ item }: { item: Memory }) => {
    const categoryColor = getCategoryColor(item.category);
    
    return (
      <Card elevation={1} style={styles.memoryCard}>
        <View style={styles.memoryHeader}>
          <View style={[styles.typeIcon, { backgroundColor: categoryColor + "20" }]}>
            <Feather name={getCategoryIcon(item.category)} size={14} color={categoryColor} />
          </View>
          <View style={styles.memoryMeta}>
            <ThemedText type="small" style={{ color: categoryColor, fontWeight: "600" }}>
              {getCategoryLabel(item.category)}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textTertiary }}>
              {formatDate(item.createdAt)}
            </ThemedText>
          </View>
          <Pressable
            onPress={() => handleDeleteMemory(item)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.deleteButton,
              { backgroundColor: pressed ? theme.destructive + "20" : "transparent" }
            ]}
          >
            <Feather name="x" size={16} color={theme.textSecondary} />
          </Pressable>
        </View>
        <ThemedText type="body" style={{ marginTop: Spacing.sm }} numberOfLines={3}>
          {item.content}
        </ThemedText>
      </Card>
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
              <ThemedText type="h2">
                memory
              </ThemedText>
              <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
                things i remember about you
              </ThemedText>
            </View>

            {memories.length > 0 ? (
              <Card elevation={1} style={styles.statsCard}>
                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <ThemedText type="h3">
                      {stats.total}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      total
                    </ThemedText>
                  </View>
                  <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />
                  <View style={styles.statItem}>
                    <ThemedText type="h3" style={{ color: theme.destructive }}>
                      {stats.byCategory.user_preference || 0}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      preferences
                    </ThemedText>
                  </View>
                  <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />
                  <View style={styles.statItem}>
                    <ThemedText type="h3" style={{ color: theme.primaryAccent }}>
                      {stats.byCategory.general || 0}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      general
                    </ThemedText>
                  </View>
                </View>
              </Card>
            ) : null}

            {memories.length > 0 ? (
              <View style={styles.clearSection}>
                <Pressable
                  onPress={handleClearAll}
                  style={[styles.clearButton, { backgroundColor: theme.destructive }]}
                >
                  <Feather name="trash-2" size={18} color="#FFFFFF" />
                  <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "600", marginLeft: Spacing.sm }}>
                    clear all
                  </ThemedText>
                </Pressable>
              </View>
            ) : null}

            {memories.length > 0 ? (
              <ThemedText type="small" style={[styles.listLabel, { color: theme.textSecondary }]}>
                all memories
              </ThemedText>
            ) : null}
          </>
        }
        ListEmptyComponent={
          isLoading ? (
            <Card elevation={1} style={styles.emptyCard}>
              <ThemedText type="body" style={{ color: theme.textSecondary }}>
                loading...
              </ThemedText>
            </Card>
          ) : (
            <Card elevation={1} style={styles.emptyCard}>
              <Feather name="database" size={48} color={theme.textTertiary} />
              <ThemedText type="h4" style={{ marginTop: Spacing.lg, textAlign: "center" }}>
                no memories yet
              </ThemedText>
              <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.sm }}>
                as you chat, important information will be automatically remembered here
              </ThemedText>
            </Card>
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
    marginBottom: Spacing.xl,
  },
  statsCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statDivider: {
    width: 1,
    height: 40,
  },
  clearSection: {
    marginBottom: Spacing.lg,
  },
  clearButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
  listLabel: {
    fontWeight: "600",
    letterSpacing: 0.5,
    marginBottom: Spacing.md,
  },
  memoryCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  memoryHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  typeIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  memoryMeta: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  deleteButton: {
    padding: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  emptyCard: {
    padding: Spacing.xl,
    alignItems: "center",
  },
});
