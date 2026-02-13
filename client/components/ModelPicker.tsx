import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  FlatList,
  Modal,
  Platform,
  Alert,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import { LOCAL_MODELS, getDownloadedModels, LocalModelConfig } from "@/lib/localLLM";
import { isAppleFoundationModelsAvailable } from "@/lib/appleFoundationModels";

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
  unavailable?: boolean;
  unavailableReason?: string;
}

interface ModelPickerProps {
  selectedModel: string;
  onSelect: (modelId: string) => void;
}

const HOT_MODELS = [
  "openai/gpt-5.2-pro",
  "openai/gpt-5.2",
  "openai/gpt-5.1",
  "openai/gpt-5-pro",
  "openai/gpt-5",
  "openai/gpt-4o",
  "openai/gpt-4o-search-preview",
  "openai/chatgpt-4o-latest",
  "anthropic/claude-opus-4.6",
  "anthropic/claude-opus-4.1",
  "anthropic/claude-sonnet-4",
  "anthropic/claude-opus-4.5",
  "google/gemini-3-pro-preview",
  "google/gemini-3-flash-preview",
  "google/gemini-2.5-pro",
  "google/gemini-2.5-flash",
  "deepseek/deepseek-v3.2",
  "deepseek/deepseek-r1",
  "x-ai/grok-4",
  "x-ai/grok-4-fast",
  "x-ai/grok-4.1-fast",
  "meta-llama/llama-4-maverick",
  "meta-llama/llama-4-scout",
  "moonshotai/kimi-k2",
  "qwen/qwen3-235b-a22b-thinking-2507",
  "qwen/qwen-max",
  "mistralai/mistral-large-2512",
  "mistralai/mistral-medium-3.1",
  "amazon/nova-premier-v1",
  "bytedance-seed/seed-1.6",
  "cohere/command-a",
];

export function ModelPicker({ selectedModel, onSelect }: ModelPickerProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [search, setSearch] = useState("");
  const [models, setModels] = useState<Model[]>([]);
  const [localModels, setLocalModels] = useState<Model[]>([]);
  const [appleModels, setAppleModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible && models.length === 0) {
      loadModels();
    }
    if (visible) {
      loadLocalModels();
      loadAppleModels();
    }
  }, [visible]);

  const loadAppleModels = async () => {
    if (Platform.OS !== "ios") {
      setAppleModels([]);
      return;
    }
    try {
      let available = false;
      try {
        available = await isAppleFoundationModelsAvailable();
      } catch {
        setAppleModels([]);
        return;
      }
      if (available) {
        setAppleModels([
          {
            id: "apple:foundation-model",
            name: "Apple Intelligence",
            provider: "Apple",
            contextLength: 4096,
            isLocal: true,
          },
        ]);
      } else {
        setAppleModels([
          {
            id: "apple:foundation-model",
            name: "Apple Intelligence",
            provider: "Apple",
            contextLength: 4096,
            isLocal: true,
            unavailable: true,
            unavailableReason: "Requires iOS 26+ with Apple Intelligence enabled",
          },
        ]);
      }
    } catch (error) {
      console.error("Failed to load apple models:", error);
      setAppleModels([]);
    }
  };

  const loadLocalModels = async () => {
    try {
      const downloaded = await getDownloadedModels();
      let llamaAvailable = false;
      try {
        const { llamaService } = await import("@/lib/llamaService");
        llamaAvailable = await llamaService.checkAvailability();
      } catch {}
      const mapped: Model[] = downloaded.map((m) => ({
        id: `local:${m.id}`,
        name: m.name,
        provider: "On Device",
        contextLength: 4096,
        isLocal: true,
        unavailable: !llamaAvailable,
        unavailableReason: "Local AI requires a development build with native modules. This feature is not available in Expo Go or standard builds.",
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

    return [...appleModels, ...localModels, ...hot, ...rest];
  }, [models, localModels, appleModels]);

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

  const allModels = [...appleModels, ...localModels, ...models];
  const selectedModelData = allModels.find((m) => m.id === selectedModel);
  const displayName = selectedModelData?.name || selectedModel.split("/").pop()?.replace("local:", "") || "Select Model";

  const handleSelect = (modelId: string) => {
    const allItems = [...appleModels, ...localModels, ...models];
    const model = allItems.find((m) => m.id === modelId);
    if (model?.unavailable) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Model Unavailable", model.unavailableReason || "This model is not available.");
      return;
    }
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

  const hotModelCount = useMemo(() => {
    return models.filter(m => HOT_MODELS.includes(m.id)).length;
  }, [models]);

  const renderModel = useCallback(({ item, index }: { item: Model; index: number }) => {
    const isHot = HOT_MODELS.includes(item.id);
    const isSelected = item.id === selectedModel;
    const isLocal = item.isLocal;
    const isApple = item.id.startsWith("apple:");
    const isUnavailable = item.unavailable === true;
    const showAppleHeader = isApple && index === 0 && !search.trim();
    const showLocalHeader = isLocal && !isApple && index === appleModels.length && localModels.length > 0 && !search.trim();
    const showCloudHeader = !isLocal && (appleModels.length > 0 || localModels.length > 0) && index === appleModels.length + localModels.length && !search.trim();
    const allModelsStart = appleModels.length + localModels.length + hotModelCount;
    const showAllModelsHeader = !isLocal && !isHot && index === allModelsStart && !search.trim();
    const credits = getCreditsPerMessage(item);

    return (
      <>
        {showAppleHeader ? (
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: 0 }]}>
            apple intelligence
          </ThemedText>
        ) : null}
        {showLocalHeader ? (
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: Spacing.lg }]}>
            on device
          </ThemedText>
        ) : null}
        {showCloudHeader ? (
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: Spacing.lg }]}>
            top picks
          </ThemedText>
        ) : null}
        {showAllModelsHeader ? (
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: Spacing.lg }]}>
            all models
          </ThemedText>
        ) : null}
        <Pressable
          style={[styles.modelItem, isUnavailable && { opacity: 0.4 }]}
          onPress={() => {
            if (isUnavailable) return;
            handleSelect(item.id);
          }}
        >
          <View style={styles.modelInfo}>
            <View style={styles.modelNameRow}>
              {isApple ? (
                <Ionicons name="logo-apple" size={15} color={isUnavailable ? theme.textSecondary : theme.primaryAccent} style={{ marginRight: 6 }} />
              ) : isLocal ? (
                <Feather name="smartphone" size={14} color={theme.primaryAccent} style={{ marginRight: 6 }} />
              ) : null}
              <ThemedText
                style={[
                  styles.modelName,
                  isSelected && !isUnavailable && { color: theme.primaryAccent },
                ]}
                numberOfLines={1}
              >
                {item.name}
              </ThemedText>
            </View>
            <ThemedText style={[styles.modelMeta, { color: theme.textSecondary }]}>
              {isUnavailable && item.unavailableReason ? item.unavailableReason : (
                <>
                  {item.provider}
                  {item.contextLength ? ` · ${Math.round(item.contextLength / 1000)}k` : ""}
                  {isLocal ? " · Free" : ""}
                  {!isLocal && credits != null ? (
                    <ThemedText style={[styles.modelPrice, { color: getPriceColor(credits) }]}>
                      {` · ~${credits} cr/msg`}
                    </ThemedText>
                  ) : null}
                </>
              )}
            </ThemedText>
          </View>
          {isSelected && !isUnavailable ? (
            <Feather name="check" size={18} color={theme.primaryAccent} />
          ) : null}
        </Pressable>
      </>
    );
  }, [selectedModel, theme, localModels.length, appleModels.length, hotModelCount, search, getCreditsPerMessage, getPriceColor]);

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
              Models{models.length > 0 ? ` (${models.length + localModels.length + appleModels.length})` : ""}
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
                search.length === 0 && localModels.length === 0 && appleModels.length === 0 ? (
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
