import React, { useState, useMemo } from "react";
import { View, StyleSheet, Pressable, Modal, FlatList, TextInput } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useModels } from "@/hooks/useConversations";
import type { Model } from "@/types/chat";

interface ModelSelectorProps {
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
}

export function ModelSelector({ selectedModel, onSelectModel }: ModelSelectorProps) {
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const { data: models = [], isLoading } = useModels();

  const currentModel = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    name: selectedModel.split("/").pop() || "Unknown",
    provider: "Cloud",
  };

  const filteredModels = useMemo(() => {
    if (!searchQuery.trim()) return models;
    
    const query = searchQuery.toLowerCase();
    return models.filter((model) => 
      model.name.toLowerCase().includes(query) ||
      model.id.toLowerCase().includes(query) ||
      model.provider.toLowerCase().includes(query)
    );
  }, [models, searchQuery]);

  const suggestions = useMemo(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) return [];
    return filteredModels.slice(0, 5);
  }, [filteredModels, searchQuery]);

  const handleSelect = (model: Model) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelectModel(model.id);
    setSearchQuery("");
    setIsOpen(false);
  };

  const handleClose = () => {
    setSearchQuery("");
    setIsOpen(false);
  };

  const formatContextLength = (length?: number) => {
    if (!length) return null;
    if (length >= 1000000) return `${(length / 1000000).toFixed(1)}M`;
    if (length >= 1000) return `${Math.round(length / 1000)}K`;
    return `${length}`;
  };

  const formatPricing = (pricing?: { prompt: number; completion: number }) => {
    if (!pricing) return null;
    return `$${pricing.prompt.toFixed(2)}/$${pricing.completion.toFixed(2)} per 1M`;
  };

  const renderModelItem = ({ item }: { item: Model }) => (
    <Pressable
      onPress={() => handleSelect(item)}
      style={[
        styles.modelItem,
        { backgroundColor: item.id === selectedModel ? theme.backgroundSecondary : "transparent" },
      ]}
      testID={`model-option-${item.id}`}
    >
      <View style={styles.modelInfo}>
        <ThemedText type="body" style={{ fontWeight: "500" }}>
          {item.name}
        </ThemedText>
        <View style={styles.modelMeta}>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {item.provider}
          </ThemedText>
          {item.contextLength ? (
            <>
              <ThemedText type="small" style={{ color: theme.textSecondary }}> · </ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {formatContextLength(item.contextLength)} ctx
              </ThemedText>
            </>
          ) : null}
        </View>
        {item.pricing ? (
          <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.xs }}>
            {formatPricing(item.pricing)}
          </ThemedText>
        ) : null}
      </View>
      {item.id === selectedModel ? (
        <Feather name="check" size={20} color={theme.link} />
      ) : null}
    </Pressable>
  );

  const renderSuggestion = ({ item }: { item: Model }) => (
    <Pressable
      onPress={() => handleSelect(item)}
      style={[styles.suggestionItem, { backgroundColor: theme.backgroundDefault }]}
    >
      <View style={styles.suggestionContent}>
        <ThemedText type="body" style={{ fontWeight: "500" }} numberOfLines={1}>
          {item.name}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {item.provider}
        </ThemedText>
      </View>
      <Feather name="arrow-up-left" size={16} color={theme.textSecondary} />
    </Pressable>
  );

  return (
    <>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setIsOpen(true);
        }}
        style={[styles.selector, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
        testID="model-selector"
      >
        <View style={styles.selectorContent}>
          <View style={[styles.indicator, { backgroundColor: theme.cloudIndicator }]} />
          <View style={styles.selectorText}>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              Model
            </ThemedText>
            <ThemedText type="body" style={{ fontWeight: "500" }} numberOfLines={1}>
              {currentModel.name}
            </ThemedText>
          </View>
        </View>
        <Feather name="chevron-down" size={20} color={theme.textSecondary} />
      </Pressable>

      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <Pressable style={styles.overlay} onPress={handleClose}>
          <View 
            style={[styles.modalContent, { backgroundColor: theme.backgroundRoot }]}
            onStartShouldSetResponder={() => true}
          >
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <ThemedText type="h4">Select Model</ThemedText>
              <Pressable onPress={handleClose} hitSlop={8}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>

            <View style={[styles.searchContainer, { borderBottomColor: theme.border }]}>
              <View style={[styles.searchInputWrapper, { backgroundColor: theme.backgroundDefault }]}>
                <Feather name="search" size={18} color={theme.textSecondary} />
                <TextInput
                  style={[styles.searchInput, { color: theme.text }]}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search models..."
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="model-search-input"
                />
                {searchQuery.length > 0 ? (
                  <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                    <Feather name="x-circle" size={18} color={theme.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
              
              {suggestions.length > 0 ? (
                <View style={styles.suggestionsContainer}>
                  <ThemedText type="small" style={[styles.suggestionsLabel, { color: theme.textSecondary }]}>
                    SUGGESTIONS
                  </ThemedText>
                  <FlatList
                    data={suggestions}
                    keyExtractor={(item) => `suggestion-${item.id}`}
                    renderItem={renderSuggestion}
                    scrollEnabled={false}
                  />
                </View>
              ) : null}
            </View>

            <View style={styles.modelCountContainer}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {isLoading ? "Loading models..." : `${filteredModels.length} models available`}
              </ThemedText>
            </View>

            <FlatList
              data={filteredModels}
              keyExtractor={(item) => item.id}
              renderItem={renderModelItem}
              contentContainerStyle={styles.modelList}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={20}
              maxToRenderPerBatch={20}
              windowSize={10}
            />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  selectorContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  indicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.md,
  },
  selectorText: {
    gap: Spacing.xs,
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    maxHeight: "85%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.xl,
    borderBottomWidth: 1,
  },
  searchContainer: {
    padding: Spacing.lg,
    borderBottomWidth: 1,
  },
  searchInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: Spacing.xs,
  },
  suggestionsContainer: {
    marginTop: Spacing.md,
  },
  suggestionsLabel: {
    fontWeight: "600",
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    marginBottom: Spacing.xs,
  },
  suggestionContent: {
    flex: 1,
    marginRight: Spacing.md,
  },
  modelCountContainer: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  modelList: {
    padding: Spacing.lg,
    paddingTop: 0,
  },
  modelItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.xs,
    marginBottom: Spacing.sm,
  },
  modelInfo: {
    gap: Spacing.xs,
    flex: 1,
    marginRight: Spacing.md,
  },
  modelMeta: {
    flexDirection: "row",
    alignItems: "center",
  },
});
