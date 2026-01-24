import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  FlatList,
  Modal,
  Animated,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

interface Model {
  id: string;
  name: string;
  provider: string;
  contextLength?: number;
  pricing?: {
    prompt: number;
    completion: number;
  };
}

interface ModelPickerProps {
  selectedModel: string;
  onSelect: (modelId: string) => void;
}

const HOT_MODELS = [
  "anthropic/claude-sonnet-4",
  "anthropic/claude-3.5-sonnet",
  "openai/gpt-4o",
  "openai/o1",
  "openai/o3-mini",
  "google/gemini-2.0-flash-exp",
  "google/gemini-2.5-pro-preview-06-05",
  "meta-llama/llama-3.3-70b-instruct",
  "deepseek/deepseek-chat-v3-0324",
  "deepseek/deepseek-r1",
  "mistralai/mistral-large-2411",
  "qwen/qwen-2.5-72b-instruct",
];

export function ModelPicker({ selectedModel, onSelect }: ModelPickerProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [search, setSearch] = useState("");
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible && models.length === 0) {
      loadModels();
    }
  }, [visible]);

  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 65,
        friction: 11,
      }).start();
    } else {
      slideAnim.setValue(0);
    }
  }, [visible]);

  const loadModels = async () => {
    setLoading(true);
    try {
      const response = await fetch(new URL("/api/models", getApiUrl()).toString());
      const data = await response.json();
      setModels(data);
    } catch (error) {
      console.error("Failed to load models:", error);
    } finally {
      setLoading(false);
    }
  };

  const sortedModels = useMemo(() => {
    if (!models.length) return [];

    const hotSet = new Set(HOT_MODELS);
    const hot: Model[] = [];
    const rest: Model[] = [];

    models.forEach((m) => {
      if (hotSet.has(m.id)) {
        hot.push(m);
      } else {
        rest.push(m);
      }
    });

    hot.sort((a, b) => HOT_MODELS.indexOf(a.id) - HOT_MODELS.indexOf(b.id));

    return [...hot, ...rest];
  }, [models]);

  const filteredModels = useMemo(() => {
    if (!search.trim()) return sortedModels;
    const query = search.toLowerCase();
    return sortedModels.filter(
      (m) =>
        m.name.toLowerCase().includes(query) ||
        m.id.toLowerCase().includes(query) ||
        m.provider.toLowerCase().includes(query)
    );
  }, [sortedModels, search]);

  const selectedModelData = models.find((m) => m.id === selectedModel);
  const displayName = selectedModelData?.name || selectedModel.split("/").pop() || "Select Model";

  const handleSelect = (modelId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelect(modelId);
    setVisible(false);
    setSearch("");
  };

  const renderModel = ({ item, index }: { item: Model; index: number }) => {
    const isHot = HOT_MODELS.includes(item.id);
    const isSelected = item.id === selectedModel;

    return (
      <Pressable
        style={styles.modelItem}
        onPress={() => handleSelect(item.id)}
      >
        <View style={styles.modelInfo}>
          <ThemedText
            style={[
              styles.modelName,
              isSelected && { color: theme.primaryAccent },
            ]}
            numberOfLines={1}
          >
            {isHot && index < 12 ? "★ " : ""}
            {item.name}
          </ThemedText>
          <ThemedText style={[styles.modelMeta, { color: theme.textSecondary }]}>
            {item.provider}
            {item.contextLength ? ` · ${Math.round(item.contextLength / 1000)}k` : ""}
          </ThemedText>
        </View>
        {isSelected ? (
          <Feather name="check" size={18} color={theme.primaryAccent} />
        ) : null}
      </Pressable>
    );
  };

  return (
    <>
      <Pressable
        style={styles.trigger}
        onPress={() => {
          setVisible(true);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }}
      >
        <ThemedText style={[styles.triggerText, { color: theme.textSecondary }]} numberOfLines={1}>
          {displayName}
        </ThemedText>
        <Feather name="chevron-down" size={16} color={theme.textSecondary} />
      </Pressable>

      <Modal
        visible={visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setVisible(false)}
      >
        <View style={[styles.modal, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
            <Pressable onPress={() => setVisible(false)} hitSlop={12}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
            <ThemedText type="h3" style={styles.headerTitle}>
              Models
            </ThemedText>
            <View style={{ width: 24 }} />
          </View>

          <View style={styles.searchContainer}>
            <Feather name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search models..."
              placeholderTextColor={theme.textSecondary}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")} hitSlop={8}>
                <Feather name="x" size={16} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ThemedText style={{ color: theme.textSecondary }}>Loading models...</ThemedText>
            </View>
          ) : (
            <FlatList
              data={filteredModels}
              renderItem={renderModel}
              keyExtractor={(item) => item.id}
              contentContainerStyle={[
                styles.listContent,
                { paddingBottom: insets.bottom + Spacing.lg },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                search.length === 0 ? (
                  <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
                    ★ Hot & New
                  </ThemedText>
                ) : null
              }
              ListEmptyComponent={
                <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                  No models found
                </ThemedText>
              }
            />
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  triggerText: {
    fontSize: 14,
    maxWidth: 150,
  },
  modal: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: Spacing.md,
  },
  modelItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
  },
  modelInfo: {
    flex: 1,
    marginRight: Spacing.md,
  },
  modelName: {
    fontSize: 16,
    marginBottom: 2,
  },
  modelMeta: {
    fontSize: 13,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    textAlign: "center",
    marginTop: Spacing.xl,
  },
});
