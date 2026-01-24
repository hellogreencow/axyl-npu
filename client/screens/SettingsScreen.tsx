import React, { useState } from "react";
import { View, StyleSheet, Pressable, Alert, ScrollView, Modal, ActivityIndicator, FlatList } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useImportChatGPT } from "@/hooks/useConversations";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { ThemeMode, ThemePreset, AccentColor } from "@/contexts/ThemeContext";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const MODE_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "system" },
  { value: "light", label: "light" },
  { value: "dark", label: "dark" },
];

const PRESET_OPTIONS: { value: ThemePreset; label: string }[] = [
  { value: "default", label: "default" },
  { value: "midnight", label: "midnight" },
  { value: "oled", label: "terminal" },
  { value: "cream", label: "cream" },
  { value: "ocean", label: "ocean" },
  { value: "forest", label: "forest" },
];

const ACCENT_OPTIONS: { value: AccentColor; label: string; color: string }[] = [
  { value: "green", label: "green", color: "#10A37F" },
  { value: "blue", label: "blue", color: "#3B82F6" },
  { value: "purple", label: "purple", color: "#8B5CF6" },
  { value: "orange", label: "orange", color: "#F97316" },
  { value: "pink", label: "pink", color: "#EC4899" },
  { value: "red", label: "red", color: "#EF4444" },
  { value: "teal", label: "teal", color: "#14B8A6" },
  { value: "yellow", label: "yellow", color: "#EAB308" },
];

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { theme, settings, setMode, setPreset, setAccentColor } = useTheme();
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("");
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [importResults, setImportResults] = useState<{ conversations: number; memories: string[] }>({ conversations: 0, memories: [] });

  const importChatGPT = useImportChatGPT();
  const { downloadedModels, selectedModel, serviceStatus } = useLocalModels();

  const handleImportChatGPT = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      setIsImporting(true);
      setImportStatus("reading file...");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const fileUri = result.assets[0].uri;
      const content = await FileSystem.readAsStringAsync(fileUri);
      const data = JSON.parse(content);

      setImportStatus("importing conversations...");
      await new Promise(r => setTimeout(r, 500));
      
      setImportStatus("analyzing with grok 4.1...");
      const importResult = await importChatGPT.mutateAsync(data);

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setImportResults({
        conversations: importResult.importedCount,
        memories: importResult.memories || [],
      });
      setIsImporting(false);
      setShowResultsModal(true);
    } catch (error) {
      console.error("Import error:", error);
      setIsImporting(false);
      Alert.alert("Import Failed", "Could not import the file. Make sure it's a valid ChatGPT export.");
    }
  };

  const getLocalModelStatus = () => {
    if (serviceStatus.isLoaded && selectedModel) {
      return selectedModel.name;
    }
    if (downloadedModels.length > 0) {
      return `${downloadedModels.length} downloaded`;
    }
    return "none";
  };

  const handleModeChange = (mode: ThemeMode) => {
    setMode(mode);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handlePresetChange = (preset: ThemePreset) => {
    setPreset(preset);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleAccentChange = (accent: AccentColor) => {
    setAccentColor(accent);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
      ]}
    >
      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        mode
      </ThemedText>
      <View style={styles.optionRow}>
        {MODE_OPTIONS.map((option, i) => (
          <Pressable
            key={option.value}
            onPress={() => handleModeChange(option.value)}
          >
            <ThemedText 
              style={[
                styles.optionText,
                { color: settings.mode === option.value ? theme.text : theme.textTertiary }
              ]}
            >
              {option.label}{i < MODE_OPTIONS.length - 1 ? " / " : ""}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        theme
      </ThemedText>
      <View style={styles.optionRow}>
        {PRESET_OPTIONS.map((option, i) => (
          <Pressable
            key={option.value}
            onPress={() => handlePresetChange(option.value)}
          >
            <ThemedText 
              style={[
                styles.optionText,
                { color: settings.preset === option.value ? theme.text : theme.textTertiary }
              ]}
            >
              {option.label}{i < PRESET_OPTIONS.length - 1 ? " / " : ""}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        accent
      </ThemedText>
      <View style={styles.colorRow}>
        {ACCENT_OPTIONS.map((option) => (
          <Pressable
            key={option.value}
            testID={`accent-${option.value}`}
            onPress={() => handleAccentChange(option.value)}
            style={styles.colorOption}
          >
            <View 
              style={[
                styles.colorDot, 
                { backgroundColor: option.color },
                settings.accentColor === option.value && styles.colorDotSelected,
              ]} 
            />
            <ThemedText 
              style={[
                styles.colorLabel,
                { color: settings.accentColor === option.value ? theme.text : theme.textTertiary }
              ]}
            >
              {option.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("LocalModels")}
      >
        <ThemedText style={{ color: theme.text }}>local models</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>{getLocalModelStatus()}</ThemedText>
      </Pressable>

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("MCPServers")}
      >
        <ThemedText style={{ color: theme.text }}>mcp servers</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>connect tools</ThemedText>
      </Pressable>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("Memory")}
      >
        <ThemedText style={{ color: theme.text }}>memory</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>what i know</ThemedText>
      </Pressable>

      <Pressable 
        style={styles.textRow}
        onPress={isImporting ? undefined : handleImportChatGPT}
      >
        <ThemedText style={{ color: theme.text }}>import chatgpt</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>
          {isImporting ? importStatus : "conversations.json"}
        </ThemedText>
      </Pressable>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.textRow}>
        <ThemedText style={{ color: theme.textTertiary }}>version</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>1.0.0</ThemedText>
      </View>

      <Modal
        visible={isImporting}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.loadingModal, { backgroundColor: theme.backgroundSecondary }]}>
            <ActivityIndicator size="small" color={theme.text} />
            <ThemedText style={[styles.loadingText, { color: theme.text }]}>{importStatus}</ThemedText>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showResultsModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.resultsModal, { backgroundColor: theme.backgroundSecondary }]}>
            <ThemedText style={{ marginBottom: Spacing.md }}>
              imported {importResults.conversations} conversations
            </ThemedText>

            {importResults.memories.length > 0 ? (
              <>
                <ThemedText style={[styles.memoriesLabel, { color: theme.textTertiary }]}>
                  {importResults.memories.length} things learned:
                </ThemedText>
                <FlatList
                  data={importResults.memories}
                  keyExtractor={(item, index) => `${index}`}
                  style={styles.memoriesList}
                  renderItem={({ item }) => (
                    <ThemedText style={[styles.memoryText, { color: theme.textSecondary }]}>
                      - {item}
                    </ThemedText>
                  )}
                />
              </>
            ) : (
              <ThemedText style={{ color: theme.textTertiary }}>
                no new insights
              </ThemedText>
            )}

            <Pressable
              style={styles.doneButton}
              onPress={() => setShowResultsModal(false)}
            >
              <ThemedText style={{ color: theme.text }}>done</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  sectionLabel: {
    fontSize: 12,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  optionText: {
    fontSize: 16,
  },
  colorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  colorOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  colorDotSelected: {
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
  },
  colorLabel: {
    fontSize: 14,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.lg,
  },
  textRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingModal: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
  },
  loadingText: {
    fontSize: 14,
  },
  resultsModal: {
    margin: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
    maxHeight: "70%",
    width: "85%",
  },
  memoriesLabel: {
    fontSize: 12,
    marginBottom: Spacing.sm,
  },
  memoriesList: {
    maxHeight: 200,
  },
  memoryText: {
    fontSize: 14,
    marginBottom: Spacing.xs,
  },
  doneButton: {
    marginTop: Spacing.lg,
    paddingVertical: Spacing.sm,
    alignItems: "center",
  },
});
