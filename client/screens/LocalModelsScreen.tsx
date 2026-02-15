import React, { useState, useMemo, useEffect } from "react";
import { View, StyleSheet, FlatList, Pressable, Alert, ActivityIndicator, Modal, TextInput, Platform, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Device from "expo-device";
import Constants from "expo-constants";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { LocalModelConfig } from "@/lib/localLLM";

function getDeviceRAM(): number {
  // Device.totalMemory returns bytes, convert to GB
  if (Device.totalMemory) {
    return Math.round(Device.totalMemory / (1024 * 1024 * 1024));
  }
  // Fallback estimates based on device type
  if (Platform.OS === "ios") {
    // Most modern iPhones have 4-8GB RAM
    return 6;
  }
  // Default fallback
  return 4;
}

function getDeviceName(): string {
  // Use device model name if available
  if (Device.modelName) {
    return Device.modelName;
  }
  if (Device.deviceName) {
    return Device.deviceName;
  }
  return Platform.OS === "ios" ? "iPhone" : "Android Device";
}

function ModelCard({
  model,
  isDownloaded,
  isSelected,
  isLoaded,
  isDownloading,
  isSelectLoading,
  downloadProgress,
  isRecommended,
  onDownload,
  onDelete,
  onSelect,
}: {
  model: LocalModelConfig;
  isDownloaded: boolean;
  isSelected: boolean;
  isLoaded: boolean;
  isDownloading: boolean;
  isSelectLoading: boolean;
  downloadProgress: number;
  isRecommended: boolean;
  onDownload: () => void;
  onDelete: () => void;
  onSelect: () => void;
}) {
  const { theme } = useTheme();

  const isNpu = !!model.isNpuOptimized;
  const npuColor = "#00C853";

  const cardStyle: ViewStyle = {
    ...styles.modelCard,
    ...(isSelected ? { borderColor: theme.localIndicator, borderWidth: 2 } : {}),
    ...(isNpu && !isSelected ? { borderColor: npuColor, borderWidth: 1.5 } : {}),
    ...(isRecommended && !isSelected && !isNpu ? { borderColor: theme.primaryAccent, borderWidth: 1 } : {}),
  };

  return (
    <Card elevation={1} style={cardStyle}>
      {isNpu ? (
        <View style={[styles.npuBanner, { backgroundColor: npuColor + "18" }]}>
          <Feather name="zap" size={12} color={npuColor} />
          <ThemedText type="small" style={{ color: npuColor, marginLeft: 4, fontWeight: "700", fontSize: 10, letterSpacing: 0.5 }}>
            QUALCOMM HEXAGON NPU
          </ThemedText>
        </View>
      ) : null}
      <View style={styles.modelHeader}>
        <View style={styles.modelInfo}>
          <View style={styles.modelNameRow}>
            <ThemedText type="body" style={{ fontWeight: "600" }}>{model.name}</ThemedText>
            {isRecommended && !isNpu ? (
              <View style={[styles.recommendedBadge, { backgroundColor: theme.primaryAccent + "20" }]}>
                <Feather name="star" size={10} color={theme.primaryAccent} />
                <ThemedText type="small" style={{ color: theme.primaryAccent, marginLeft: 2, fontSize: 10 }}>best fit</ThemedText>
              </View>
            ) : null}
          </View>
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
            {isSelectLoading ? (
              <View style={[styles.actionButton, { backgroundColor: theme.link }]}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <ThemedText type="small" style={{ color: "#FFFFFF", marginLeft: 6, fontWeight: "600" }}>Loading...</ThemedText>
              </View>
            ) : isSelected && isLoaded ? (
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
  const { theme } = useTheme();
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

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
  } = useLocalModels();

  const [loadingModelId, setLoadingModelId] = useState<string | null>(null);

  const deviceRAM = getDeviceRAM();

  const recommendedModels = useMemo(() => {
    return models
      .filter(m => m.ramRequired <= deviceRAM)
      .sort((a, b) => b.ramRequired - a.ramRequired)
      .slice(0, 3)
      .map(m => m.id);
  }, [models, deviceRAM]);

  const sortedModels = useMemo(() => {
    const npu = models.filter(m => m.isNpuOptimized);
    const gguf = models.filter(m => !m.isNpuOptimized);
    return [...npu, ...gguf];
  }, [models]);

  const filteredModels = useMemo(() => {
    const base = searchQuery.trim() ? sortedModels : sortedModels;
    if (!searchQuery.trim()) return base;
    const query = searchQuery.toLowerCase();
    return base.filter(m => 
      m.name.toLowerCase().includes(query) ||
      m.description.toLowerCase().includes(query)
    );
  }, [sortedModels, searchQuery]);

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
    if (serviceStatus.error && serviceStatus.error.includes("native module")) {
      Alert.alert(
        "Development Build Required",
        "Local AI requires a development build with native modules included. Models can be downloaded but won't run in Expo Go.",
        [{ text: "OK" }]
      );
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setLoadingModelId(modelId);
    try {
      const success = await selectModel(modelId);
      if (success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Alert.alert("Failed to Load", serviceStatus.error || "Could not load the model");
      }
    } catch (error) {
      Alert.alert("Error", error instanceof Error ? error.message : "Unknown error");
    } finally {
      setLoadingModelId(null);
    }
  };

  const firstGgufIndex = useMemo(() => {
    return filteredModels.findIndex(m => !m.isNpuOptimized);
  }, [filteredModels]);

  const renderModel = ({ item, index }: { item: LocalModelConfig; index: number }) => {
    const isDownloadedModel = downloadedModels.some((m) => m.id === item.id);
    const isSelectedModel = selectedModel?.id === item.id;
    const downloading = isDownloading[item.id] || false;
    const progress = downloadProgress[item.id]?.percentage || 0;
    const isRecommended = recommendedModels.includes(item.id);

    const showGgufHeader = index === firstGgufIndex && firstGgufIndex > 0;

    return (
      <>
        {showGgufHeader ? (
          <View style={{ marginTop: Spacing.xl, marginBottom: Spacing.sm }}>
            <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              GGUF models (NPU / GPU / CPU)
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
              universal format — automatically selects best available hardware
            </ThemedText>
          </View>
        ) : null}
        <ModelCard
          model={item}
          isDownloaded={isDownloadedModel}
          isSelected={isSelectedModel}
          isLoaded={isSelectedModel && serviceStatus.isLoaded}
          isDownloading={downloading}
          isSelectLoading={loadingModelId === item.id}
          downloadProgress={progress}
          isRecommended={isRecommended}
          onDownload={() => handleDownload(item.id)}
          onDelete={() => handleDelete(item)}
          onSelect={() => handleSelect(item.id)}
        />
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerHeight + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredModels}
        keyExtractor={(item) => item.id}
        renderItem={renderModel}
        ListHeaderComponent={
          <View style={styles.header}>
            <ThemedText type="h3">on-device ai</ThemedText>
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
              powered by nexa sdk — run ai completely offline on your device
            </ThemedText>

            <View style={[styles.deviceInfo, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="cpu" size={16} color={theme.textSecondary} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginLeft: Spacing.sm }}>
                {getDeviceName()} | {deviceRAM}GB RAM | Qualcomm Snapdragon
              </ThemedText>
            </View>

            {serviceStatus.isLoaded && serviceStatus.backend ? (
              <View style={[styles.deviceInfo, {
                backgroundColor: serviceStatus.backend.includes("npu") ? "#00C853" + "15" : theme.backgroundDefault,
                marginTop: Spacing.sm,
                borderWidth: serviceStatus.backend.includes("npu") ? 1 : 0,
                borderColor: "#00C853" + "40",
              }]}>
                <Feather name="zap" size={16} color={serviceStatus.backend.includes("npu") ? "#00C853" : theme.localIndicator} />
                <View style={{ marginLeft: Spacing.sm, flex: 1 }}>
                  <ThemedText type="small" style={{ color: serviceStatus.backend.includes("npu") ? "#00C853" : theme.text, fontWeight: "700" }}>
                    {serviceStatus.backend.includes("qualcomm-hexagon-npu") ? "Running on Qualcomm Hexagon NPU" :
                     serviceStatus.backend.includes("adreno") ? "Running on Qualcomm Adreno GPU" :
                     serviceStatus.backend === "cpu" ? "Running on CPU" :
                     `Runtime: ${serviceStatus.backend}`}
                  </ThemedText>
                  {(serviceStatus.lastProfile?.decodingSpeed != null || serviceStatus.lastProfile?.ttftMs != null) ? (
                    <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
                      {serviceStatus.lastProfile?.decodingSpeed != null
                        ? `${serviceStatus.lastProfile.decodingSpeed.toFixed(1)} tok/s`
                        : ""}
                      {serviceStatus.lastProfile?.ttftMs != null
                        ? ` | TTFT ${Math.round(serviceStatus.lastProfile.ttftMs)}ms`
                        : ""}
                    </ThemedText>
                  ) : null}
                </View>
              </View>
            ) : null}

            <Pressable 
              style={[styles.searchButton, { backgroundColor: theme.backgroundDefault }]}
              onPress={() => setShowSearchModal(true)}
            >
              <Feather name="search" size={16} color={theme.textSecondary} />
              <ThemedText type="body" style={{ color: theme.textSecondary, marginLeft: Spacing.sm }}>
                search models...
              </ThemedText>
            </Pressable>

            {!isSupported ? (
              <View style={[styles.warningBox, { backgroundColor: theme.destructive + "20", borderColor: theme.destructive }]}>
                <Feather name="alert-triangle" size={20} color={theme.destructive} />
                <ThemedText type="small" style={{ color: theme.destructive, marginLeft: Spacing.sm, flex: 1 }}>
                  {unsupportedReason}
                </ThemedText>
              </View>
            ) : null}

            {isSupported && serviceStatus.error && serviceStatus.error.includes("native module") ? (
              <View style={[styles.warningBox, { backgroundColor: theme.link + "20", borderColor: theme.link }]}>
                <Feather name="info" size={20} color={theme.link} />
                <ThemedText type="small" style={{ color: theme.link, marginLeft: Spacing.sm, flex: 1 }}>
                  Local AI requires a development build. Models can be downloaded but won't run until you build the app with native modules included.
                </ThemedText>
              </View>
            ) : null}

            <ThemedText type="small" style={[styles.sectionLabel, { color: "#00C853", fontWeight: "700" }]}>
              NPU-optimized models (recommended)
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
              compiled for Qualcomm Hexagon NPU — maximum on-device performance
            </ThemedText>
          </View>
        }
      />

      <Modal
        visible={showSearchModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSearchModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.searchModal, { backgroundColor: theme.backgroundSecondary }]}>
            <View style={styles.searchModalHeader}>
              <ThemedText type="h4">find models</ThemedText>
              <Pressable onPress={() => setShowSearchModal(false)} hitSlop={8}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>

            <View style={[styles.searchInputContainer, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="search" size={16} color={theme.textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                placeholder="search by name or capability..."
                placeholderTextColor={theme.textTertiary}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
              />
              {searchQuery.length > 0 ? (
                <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                  <Feather name="x-circle" size={16} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.deviceInfoModal, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="cpu" size={14} color={theme.primaryAccent} />
              <ThemedText type="small" style={{ color: theme.text, marginLeft: Spacing.sm }}>
                your device: {deviceRAM}GB RAM
              </ThemedText>
            </View>

            <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
              models requiring more than {deviceRAM}GB may run slowly
            </ThemedText>

            <FlatList
              data={filteredModels}
              keyExtractor={(item) => item.id}
              style={styles.searchResultsList}
              renderItem={({ item }) => {
                const canRun = item.ramRequired <= deviceRAM;
                return (
                  <Pressable
                    style={[styles.searchResultItem, { backgroundColor: theme.backgroundDefault }]}
                    onPress={() => {
                      setShowSearchModal(false);
                      setSearchQuery("");
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.searchResultNameRow}>
                        <ThemedText type="body" style={{ fontWeight: "500" }}>{item.name}</ThemedText>
                        {canRun ? (
                          <Feather name="check-circle" size={14} color={theme.localIndicator} style={{ marginLeft: 6 }} />
                        ) : (
                          <Feather name="alert-circle" size={14} color={theme.destructive} style={{ marginLeft: 6 }} />
                        )}
                      </View>
                      <ThemedText type="small" style={{ color: theme.textSecondary }}>
                        {item.size} | {item.ramRequired}GB RAM
                      </ThemedText>
                    </View>
                    {recommendedModels.includes(item.id) ? (
                      <View style={[styles.recommendedBadge, { backgroundColor: theme.primaryAccent + "20" }]}>
                        <Feather name="star" size={10} color={theme.primaryAccent} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptySearch}>
                  <ThemedText type="body" style={{ color: theme.textSecondary }}>
                    no models found
                  </ThemedText>
                </View>
              }
            />
          </View>
        </View>
      </Modal>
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
  deviceInfo: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.md,
  },
  searchButton: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.sm,
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginTop: Spacing.lg,
  },
  sectionLabel: {
    fontWeight: "600",
    marginTop: Spacing["2xl"],
    marginBottom: Spacing.sm,
    letterSpacing: 0.5,
  },
  npuBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.xs,
    marginBottom: Spacing.sm,
    alignSelf: "flex-start",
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
  modelNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  recommendedBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  searchModal: {
    width: "90%",
    maxHeight: "80%",
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
  },
  searchModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: "Manrope_400Regular",
  },
  deviceInfoModal: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.sm,
    borderRadius: BorderRadius.xs,
    marginTop: Spacing.md,
  },
  searchResultsList: {
    marginTop: Spacing.lg,
    maxHeight: 300,
  },
  searchResultItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.sm,
  },
  searchResultNameRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  emptySearch: {
    padding: Spacing.xl,
    alignItems: "center",
  },
});
