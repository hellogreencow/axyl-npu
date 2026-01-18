import React, { useState } from "react";
import { View, StyleSheet, Pressable, Modal, FlatList } from "react-native";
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
  const { theme, isDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const { data: models = [] } = useModels();

  const currentModel = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    name: selectedModel.split("/").pop() || "Unknown",
    provider: "Cloud",
  };

  const handleSelect = (model: Model) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelectModel(model.id);
    setIsOpen(false);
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
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {item.provider}
        </ThemedText>
      </View>
      {item.id === selectedModel ? (
        <Feather name="check" size={20} color={theme.link} />
      ) : null}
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
            <ThemedText type="body" style={{ fontWeight: "500" }}>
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
        onRequestClose={() => setIsOpen(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setIsOpen(false)}>
          <View style={[styles.modalContent, { backgroundColor: theme.backgroundRoot }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <ThemedText type="h4">Select Model</ThemedText>
              <Pressable onPress={() => setIsOpen(false)} hitSlop={8}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>
            <FlatList
              data={models}
              keyExtractor={(item) => item.id}
              renderItem={renderModelItem}
              contentContainerStyle={styles.modelList}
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
  },
  indicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.md,
  },
  selectorText: {
    gap: Spacing.xs,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    maxHeight: "70%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.xl,
    borderBottomWidth: 1,
  },
  modelList: {
    padding: Spacing.lg,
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
  },
});
