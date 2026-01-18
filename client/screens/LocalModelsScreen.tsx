import React, { useState } from "react";
import { View, StyleSheet, FlatList, Pressable, Alert, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { LocalModelConfig } from "@/lib/localLLM";

function ModelCard({
  model,
  isDownloaded,
  isSelected,
  isDownloading,
  downloadProgress,
  onDownload,
  onDelete,
  onSelect,
}: {
  model: LocalModelConfig;
  isDownloaded: boolean;
  isSelected: boolean;
  isDownloading: boolean;
  downloadProgress: number;
  onDownload: () => void;
  onDelete: () => void;
  onSelect: () => void;
}) {
  const { theme } = useTheme();

  return (
    <Card elevation={1} style={[styles.modelCard, isSelected ? { borderColor: theme.localIndicator, borderWidth: 2 } : null]}>
      <View style={styles.modelHeader}>
        <View style={styles.modelInfo}>
          <ThemedText type="body" style={{ fontWeight: "600" }}>{model.name}</ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>{model.size} | {model.ramRequired}GB RAM</ThemedText>
        </View>
        {isDownloaded ? (
          <View style={[styles.downloadedBadge, { backgroundColor: theme.localIndicator + "20" }]}>
            <Feather name="check-circle" size={14} color={theme.localIndicator} />
            <ThemedText type="small" style={{ color: theme.localIndicator, marginLeft: 4 }}>Downloaded</ThemedText>
          </View>
        ) : null}
      </View>

      <ThemedText type="small" style={[styles.modelDescription, { color: theme.textSecondary }]}>
        {model.description}
      </ThemedText>

      <View style={styles.modelActions}>
        {isDownloading ? (
          <View style={styles.progressContainer}>
            <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
              <View style={[styles.progressFill, { width: `${downloadProgress}%`, backgroundColor: theme.link }]} />
            </View>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 4 }}>
              Downloading... {downloadProgress.toFixed(0)}%
            </ThemedText>
          </View>
        ) : isDownloaded ? (
          <View style={styles.downloadedActions}>
            {isSelected ? (
              <View style={[styles.selectedBadge, { backgroundColor: theme.localIndicator }]}>
                <Feather name="check" size={14} color="#FFFFFF" />
                <ThemedText type="small" style={{ color: "#FFFFFF", marginLeft: 4, fontWeight: "600" }}>Active Model</ThemedText>
              </View>
            ) : (
              <Pressable onPress={onSelect} style={[styles.actionButton, { backgroundColor: theme.link }]}>
                <ThemedText type="small" style={{ color: "#FFFFFF", fontWeight: "600" }}>Use This Model</ThemedText>
              </Pressable>
            )}
            <Pressable onPress={onDelete} style={styles.deleteButton} hitSlop={8}>
              <Feather name="trash-2" size={18} color={theme.destructive} />
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={onDownload} style={[styles.actionButton, { backgroundColor: theme.link }]}>
            <Feather name="download" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
            <ThemedText type="small" style={{ color: "#FFFFFF", fontWeight: "600" }}>Download</ThemedText>
          </Pressable>
        )}
      </View>
    </Card>
  );
}

export default function LocalModelsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const {
    models,
    downloadedModels,
    selectedModel,
    isSupported,
    unsupportedReason,
    serviceStatus,
    downloadProgress,
    isDownloading,
    downloadModelById,
    deleteModelById,
    selectModel,
    loadSelectedModel,
  } = useLocalModels();

  const [isLoading, setIsLoading] = useState(false);

  const handleDownload = async (modelId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await downloadModelById(modelId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert("Download Failed", error instanceof Error ? error.message : "Unknown error");
    }
  };

  const handleDelete = (model: LocalModelConfig) => {
    Alert.alert(
      "Delete Model",
      `Are you sure you want to delete ${model.name}? You can download it again later.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteModelById(model.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch (error) {
              Alert.alert("Delete Failed", error instanceof Error ? error.message : "Unknown error");
            }
          },
        },
      ]
    );
  };

  const handleSelect = async (modelId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await selectModel(modelId);
  };

  const handleLoadModel = async () => {
    if (!selectedModel) return;
    
    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    try {
      const success = await loadSelectedModel();
      if (success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Model Loaded", `${selectedModel.name} is now ready for offline chat!`);
      } else {
        Alert.alert("Failed to Load", serviceStatus.error || "Could not load the model");
      }
    } catch (error) {
      Alert.alert("Error", error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  };

  const renderModel = ({ item }: { item: LocalModelConfig }) => {
    const isDownloadedModel = downloadedModels.some((m) => m.id === item.id);
    const isSelectedModel = selectedModel?.id === item.id;
    const downloading = isDownloading[item.id] || false;
    const progress = downloadProgress[item.id]?.percentage || 0;

    return (
      <ModelCard
        model={item}
        isDownloaded={isDownloadedModel}
        isSelected={isSelectedModel}
        isDownloading={downloading}
        downloadProgress={progress}
        onDownload={() => handleDownload(item.id)}
        onDelete={() => handleDelete(item)}
        onSelect={() => handleSelect(item.id)}
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.xl, paddingBottom: tabBarHeight + Spacing.xl },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={models}
        keyExtractor={(item) => item.id}
        renderItem={renderModel}
        ListHeaderComponent={
          <View style={styles.header}>
            <ThemedText type="h3">Local AI Models</ThemedText>
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
              Download models to run AI completely offline on your device
            </ThemedText>

            {!isSupported ? (
              <View style={[styles.warningBox, { backgroundColor: theme.destructive + "20", borderColor: theme.destructive }]}>
                <Feather name="alert-triangle" size={20} color={theme.destructive} />
                <ThemedText type="small" style={{ color: theme.destructive, marginLeft: Spacing.sm, flex: 1 }}>
                  {unsupportedReason}
                </ThemedText>
              </View>
            ) : !serviceStatus.isAvailable ? (
              <View style={[styles.warningBox, { backgroundColor: theme.cloudIndicator + "20", borderColor: theme.cloudIndicator }]}>
                <Feather name="info" size={20} color={theme.cloudIndicator} />
                <ThemedText type="small" style={{ color: theme.cloudIndicator, marginLeft: Spacing.sm, flex: 1 }}>
                  To enable local AI, create a development build with: npx expo prebuild && npx expo run:ios
                </ThemedText>
              </View>
            ) : null}

            {selectedModel && serviceStatus.isAvailable ? (
              <View style={styles.loadSection}>
                <View style={[styles.selectedModelBox, { backgroundColor: theme.backgroundDefault }]}>
                  <View style={[styles.statusDot, { backgroundColor: serviceStatus.isLoaded ? theme.localIndicator : theme.textSecondary }]} />
                  <View style={{ flex: 1 }}>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>Selected Model</ThemedText>
                    <ThemedText type="body" style={{ fontWeight: "600" }}>{selectedModel.name}</ThemedText>
                  </View>
                  <Pressable
                    onPress={handleLoadModel}
                    disabled={isLoading || serviceStatus.isLoaded}
                    style={[
                      styles.loadButton,
                      { backgroundColor: serviceStatus.isLoaded ? theme.localIndicator : theme.link },
                    ]}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Feather name={serviceStatus.isLoaded ? "check" : "play"} size={16} color="#FFFFFF" />
                        <ThemedText type="small" style={{ color: "#FFFFFF", marginLeft: 6, fontWeight: "600" }}>
                          {serviceStatus.isLoaded ? "Loaded" : "Load Model"}
                        </ThemedText>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : null}

            <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              AVAILABLE MODELS
            </ThemedText>
          </View>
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
    paddingHorizontal: Spacing.lg,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginTop: Spacing.lg,
  },
  loadSection: {
    marginTop: Spacing.xl,
  },
  selectedModelBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.md,
  },
  loadButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  sectionLabel: {
    fontWeight: "600",
    marginTop: Spacing["2xl"],
    marginBottom: Spacing.sm,
    letterSpacing: 0.5,
  },
  modelCard: {
    marginBottom: Spacing.md,
    padding: Spacing.lg,
  },
  modelHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  modelInfo: {
    flex: 1,
  },
  downloadedBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
  },
  modelDescription: {
    marginTop: Spacing.sm,
  },
  modelActions: {
    marginTop: Spacing.lg,
  },
  progressContainer: {
    width: "100%",
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
  },
  downloadedActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  selectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  deleteButton: {
    padding: Spacing.sm,
  },
});
