import React, { useEffect, useState, useCallback } from "react";
import { View, StyleSheet, FlatList, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { 
  Memory, 
  getAllMemories, 
  deleteMemory, 
  clearAllMemories,
  getMemoryStats 
} from "@/lib/memoryStore";

export function MemoryScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [memories, setMemories] = useState<Memory[]>([]);
  const [stats, setStats] = useState<{ total: number; byType: Record<Memory["type"], number> } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMemories = useCallback(async () => {
    setLoading(true);
    const [allMemories, memoryStats] = await Promise.all([
      getAllMemories(),
      getMemoryStats(),
    ]);
    setMemories(allMemories.sort((a, b) => b.timestamp - a.timestamp));
    setStats(memoryStats);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMemories();
  }, [loadMemories]);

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
            await deleteMemory(memory.id);
            await loadMemories();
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
            await clearAllMemories();
            await loadMemories();
          },
        },
      ]
    );
  };

  const getTypeIcon = (type: Memory["type"]): keyof typeof Feather.glyphMap => {
    switch (type) {
      case "fact":
        return "info";
      case "preference":
        return "heart";
      case "context":
        return "message-circle";
      case "conversation":
        return "message-square";
      default:
        return "database";
    }
  };

  const getTypeColor = (type: Memory["type"]) => {
    switch (type) {
      case "fact":
        return theme.infoText;
      case "preference":
        return theme.destructive;
      case "context":
        return theme.primaryAccent;
      case "conversation":
        return theme.localIndicator;
      default:
        return theme.textSecondary;
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const renderMemory = ({ item }: { item: Memory }) => {
    const typeColor = getTypeColor(item.type);
    
    return (
      <Card elevation={1} style={styles.memoryCard}>
        <View style={styles.memoryHeader}>
          <View style={[styles.typeIcon, { backgroundColor: typeColor + "20" }]}>
            <Feather name={getTypeIcon(item.type)} size={14} color={typeColor} />
          </View>
          <View style={styles.memoryMeta}>
            <ThemedText type="small" style={{ color: typeColor, fontWeight: "600", textTransform: "capitalize" }}>
              {item.type}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textTertiary }}>
              {formatDate(item.timestamp)}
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
        <View style={styles.importanceBar}>
          <View 
            style={[
              styles.importanceFill, 
              { 
                width: `${item.importance * 100}%`,
                backgroundColor: typeColor + "60",
              }
            ]} 
          />
        </View>
      </Card>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        data={memories}
        keyExtractor={(item) => item.id}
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
                Memory
              </ThemedText>
              <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
                Jarvis automatically remembers important information
              </ThemedText>
            </View>

            {stats ? (
              <Card elevation={1} style={styles.statsCard}>
                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <ThemedText type="h3">
                      {stats.total}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      Total
                    </ThemedText>
                  </View>
                  <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />
                  <View style={styles.statItem}>
                    <ThemedText type="h3" style={{ color: theme.destructive }}>
                      {stats.byType.preference}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      Preferences
                    </ThemedText>
                  </View>
                  <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />
                  <View style={styles.statItem}>
                    <ThemedText type="h3" style={{ color: theme.primaryAccent }}>
                      {stats.byType.context}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      Context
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
                    Clear All Memories
                  </ThemedText>
                </Pressable>
              </View>
            ) : null}

            {memories.length > 0 ? (
              <ThemedText type="small" style={[styles.listLabel, { color: theme.textSecondary }]}>
                RECENT MEMORIES
              </ThemedText>
            ) : null}
          </>
        }
        ListEmptyComponent={
          loading ? (
            <Card elevation={1} style={styles.emptyCard}>
              <ThemedText type="body" style={{ color: theme.textSecondary }}>
                Loading memories...
              </ThemedText>
            </Card>
          ) : (
            <Card elevation={1} style={styles.emptyCard}>
              <Feather name="database" size={48} color={theme.textTertiary} />
              <ThemedText type="h4" style={{ marginTop: Spacing.lg, textAlign: "center" }}>
                No Memories Yet
              </ThemedText>
              <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.sm }}>
                As you chat with Jarvis, important information will be automatically remembered here.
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
  importanceBar: {
    height: 3,
    backgroundColor: "rgba(128,128,128,0.2)",
    borderRadius: 1.5,
    marginTop: Spacing.md,
    overflow: "hidden",
  },
  importanceFill: {
    height: "100%",
    borderRadius: 1.5,
  },
  emptyCard: {
    padding: Spacing.xl,
    alignItems: "center",
  },
});
