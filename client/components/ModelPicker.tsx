import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  FlatList,
  Modal,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import { LOCAL_MODELS, getDownloadedModels, LocalModelConfig } from "@/lib/localLLM";

interface Model {
  id: string;
  name: string;
  provider: string;
  contextLength?: number;
  pricing?: {
    prompt: number;
    completion: number;
  };
  creditsPerMessage?: number;
  isLocal?: boolean;
}

interface ModelPickerProps {
  selectedModel: string;
  onSelect: (modelId: string) => void;
}

const HOT_MODELS = [
  "openai/gpt-5.2",
  "openai/gpt-5",
  "anthropic/claude-opus-4.5",
  "anthropic/claude-sonnet-4",
  "google/gemini-3-pro",
  "google/gemini-2.0-flash",
  "openai/o3-mini",
  "deepseek/deepseek-v3.2",
  "deepseek/deepseek-r1",
  "meta-llama/llama-3.3-70b-instruct",
  "mistralai/devstral-2",
  "openai/gpt-4.1-mini",
];

export function ModelPicker({ selectedModel, onSelect }: ModelPickerProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [search, setSearch] = useState("");
  const [models, setModels] = useState<Model[]>([]);
  const [localModels, setLocalModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible && models.length === 0) {
      loadModels();
    }
    if (visible) {
      loadLocalModels();
    }
  }, [visible]);

  const loadLocalModels = async () => {
    try {
      const downloaded = await getDownloadedModels();
      const mapped: Model[] = downloaded.map((m) => ({
        id: `local:${m.id}`,
        name: m.name,
        provider: "On Device",
        contextLength: 4096,
        isLocal: true,
      }));
      setLocalModels(mapped);
    } catch (error) {
      console.error("Failed to load local models:", error);
    }
  };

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

    return [...localModels, ...hot, ...rest];
  }, [models, localModels]);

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

  const allModels = [...localModels, ...models];
  const selectedModelData = allModels.find((m) => m.id === selectedModel);
  const displayName = selectedModelData?.name || selectedModel.split("/").pop()?.replace("local:", "") || "Select Model";

  const handleSelect = (modelId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelect(modelId);
    setVisible(false);
    setSearch("");
  };

  const getCreditsPerMessage = useCallback((model: Model): number | null => {
    if (model.isLocal) return null;
    if (model.creditsPerMessage != null) {
      return Math.round(model.creditsPerMessage * 100) / 100;
    }
    if (model.pricing) {
      const cost = ((model.pricing.prompt * 1000 + model.pricing.completion * 500) / 1_000_000) / 0.01 / 0.70;
      return Math.round(cost * 100) / 100;
    }
    return null;
  }, []);

  const getPriceColor = useCallback((credits: number): string => {
    if (credits < 0.5) return "#22C55E";
    if (credits <= 2) return theme.textSecondary;
    if (credits <= 10) return "#F59E0B";
    return "#EF4444";
  }, [theme.textSecondary]);

  const renderModel = useCallback(({ item, index }: { item: Model; index: number }) => {
    const isHot = HOT_MODELS.includes(item.id);
    const isSelected = item.id === selectedModel;
    const isLocal = item.isLocal;
    const showLocalHeader = isLocal && index === 0 && !search.trim();
    const showCloudHeader = !isLocal && localModels.length > 0 && index === localModels.length && !search.trim();
    const credits = getCreditsPerMessage(item);

    return (
      <>
        {showLocalHeader ? (
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: 0 }]}>
            on device
          </ThemedText>
        ) : null}
        {showCloudHeader ? (
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: Spacing.lg }]}>
            top picks
          </ThemedText>
        ) : null}
        <Pressable
          style={styles.modelItem}
          onPress={() => handleSelect(item.id)}
        >
          <View style={styles.modelInfo}>
            <View style={styles.modelNameRow}>
              {isLocal ? (
                <Feather name="smartphone" size={14} color={theme.primaryAccent} style={{ marginRight: 6 }} />
              ) : null}
              <ThemedText
                style={[
                  styles.modelName,
                  isSelected && { color: theme.primaryAccent },
                ]}
                numberOfLines={1}
              >
                {item.name}
              </ThemedText>
            </View>
            <ThemedText style={[styles.modelMeta, { color: theme.textSecondary }]}>
              {item.provider}
              {item.contextLength ? ` · ${Math.round(item.contextLength / 1000)}k` : ""}
              {isLocal ? " · Free" : ""}
              {!isLocal && credits != null ? (
                <ThemedText style={[styles.modelPrice, { color: getPriceColor(credits) }]}>
                  {` · ~${credits} cr/msg`}
                </ThemedText>
              ) : null}
            </ThemedText>
          </View>
          {isSelected ? (
            <Feather name="check" size={18} color={theme.primaryAccent} />
          ) : null}
        </Pressable>
      </>
    );
  }, [selectedModel, theme, localModels.length, search, getCreditsPerMessage, getPriceColor]);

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
                { paddingBottom: insets.bottom + 100 },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              removeClippedSubviews={true}
              maxToRenderPerBatch={15}
              windowSize={7}
              initialNumToRender={20}
              updateCellsBatchingPeriod={30}
              ListHeaderComponent={
                search.length === 0 && localModels.length === 0 ? (
                  <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
                    top picks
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
  modelNameRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  modelName: {
    fontSize: 16,
    marginBottom: 2,
    flex: 1,
  },
  modelMeta: {
    fontSize: 13,
  },
  modelPrice: {
    fontSize: 12,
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
