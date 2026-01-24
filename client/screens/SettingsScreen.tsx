import React, { useState } from "react";
import { View, StyleSheet, Pressable, Alert, ScrollView, Modal, ActivityIndicator, FlatList } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useImportChatGPT } from "@/hooks/useConversations";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { ThemeMode, ThemePreset, AccentColor } from "@/contexts/ThemeContext";

interface SettingsRowProps {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  rightElement?: React.ReactNode;
  destructive?: boolean;
}

function SettingsRow({ icon, title, subtitle, onPress, rightElement, destructive }: SettingsRowProps) {
  const { theme } = useTheme();
  
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingsRow,
        { backgroundColor: pressed ? theme.backgroundSecondary : "transparent" },
      ]}
      disabled={!onPress}
    >
      <View style={[styles.iconContainer, { backgroundColor: destructive ? theme.destructive + "20" : theme.backgroundSecondary }]}>
        <Feather name={icon} size={18} color={destructive ? theme.destructive : theme.primaryAccent} />
      </View>
      <View style={styles.rowContent}>
        <ThemedText type="body" style={[styles.rowTitle, destructive ? { color: theme.destructive } : null]}>
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {rightElement || (onPress ? <Feather name="chevron-right" size={20} color={theme.textSecondary} /> : null)}
    </Pressable>
  );
}

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const MODE_OPTIONS: { value: ThemeMode; label: string; icon: keyof typeof Feather.glyphMap }[] = [
  { value: "system", label: "System", icon: "smartphone" },
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
];

const PRESET_OPTIONS: { value: ThemePreset; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "midnight", label: "Midnight" },
  { value: "oled", label: "OLED" },
  { value: "cream", label: "Cream" },
  { value: "ocean", label: "Ocean" },
  { value: "forest", label: "Forest" },
];

const ACCENT_OPTIONS: { value: AccentColor; color: string }[] = [
  { value: "green", color: "#10A37F" },
  { value: "blue", color: "#3B82F6" },
  { value: "purple", color: "#8B5CF6" },
  { value: "orange", color: "#F97316" },
  { value: "pink", color: "#EC4899" },
  { value: "red", color: "#EF4444" },
  { value: "teal", color: "#14B8A6" },
  { value: "yellow", color: "#EAB308" },
];

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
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
      return `${selectedModel.name} loaded`;
    }
    if (downloadedModels.length > 0) {
      return `${downloadedModels.length} model${downloadedModels.length > 1 ? "s" : ""} downloaded`;
    }
    return "No models downloaded";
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
      <Card style={styles.section}>
        <ThemedText type="small" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          APPEARANCE
        </ThemedText>
        
        <View style={styles.optionGroup}>
          <ThemedText type="body" style={styles.optionLabel}>Mode</ThemedText>
          <View style={styles.modeButtons}>
            {MODE_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                style={[
                  styles.modeButton,
                  { 
                    backgroundColor: settings.mode === option.value 
                      ? theme.primaryAccent 
                      : theme.backgroundSecondary,
                  },
                ]}
                onPress={() => handleModeChange(option.value)}
              >
                <Feather 
                  name={option.icon} 
                  size={16} 
                  color={settings.mode === option.value ? "#fff" : theme.textSecondary} 
                />
                <ThemedText 
                  type="small" 
                  style={{ 
                    color: settings.mode === option.value ? "#fff" : theme.text,
                    marginLeft: Spacing.xs,
                  }}
                >
                  {option.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.optionGroup}>
          <ThemedText type="body" style={styles.optionLabel}>Theme</ThemedText>
          <View style={styles.presetButtons}>
            {PRESET_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                style={[
                  styles.presetButton,
                  { 
                    backgroundColor: settings.preset === option.value 
                      ? theme.primaryAccent 
                      : theme.backgroundSecondary,
                    borderColor: settings.preset === option.value 
                      ? theme.primaryAccent 
                      : theme.border,
                  },
                ]}
                onPress={() => handlePresetChange(option.value)}
              >
                <ThemedText 
                  type="small" 
                  style={{ 
                    color: settings.preset === option.value ? "#fff" : theme.text,
                  }}
                >
                  {option.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.optionGroup}>
          <ThemedText type="body" style={styles.optionLabel}>Accent Color</ThemedText>
          <View style={styles.colorButtons}>
            {ACCENT_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                testID={`accent-${option.value}`}
                style={[
                  styles.colorButton,
                  { backgroundColor: option.color },
                  settings.accentColor === option.value && styles.colorButtonSelected,
                ]}
                onPress={() => handleAccentChange(option.value)}
              >
                {settings.accentColor === option.value ? (
                  <Feather name="check" size={16} color="#fff" />
                ) : null}
              </Pressable>
            ))}
          </View>
        </View>
      </Card>

      <Card style={styles.section}>
        <ThemedText type="small" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          AI MODELS
        </ThemedText>
        <SettingsRow
          icon="cpu"
          title="Local Models"
          subtitle={getLocalModelStatus()}
          onPress={() => navigation.navigate("LocalModels")}
        />
        <SettingsRow
          icon="server"
          title="MCP Servers"
          subtitle="Connect to external tools"
          onPress={() => navigation.navigate("MCPServers")}
        />
      </Card>

      <Card style={styles.section}>
        <ThemedText type="small" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          DATA
        </ThemedText>
        <SettingsRow
          icon="bookmark"
          title="Memory"
          subtitle="Things I remember about you"
          onPress={() => navigation.navigate("Memory")}
        />
        <SettingsRow
          icon="download"
          title="Import ChatGPT"
          subtitle={isImporting ? importStatus : "Import conversations.json"}
          onPress={isImporting ? undefined : handleImportChatGPT}
        />
      </Card>

      <Card style={styles.section}>
        <ThemedText type="small" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          ABOUT
        </ThemedText>
        <SettingsRow
          icon="info"
          title="Version"
          rightElement={
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              1.0.0
            </ThemedText>
          }
        />
      </Card>

      <Modal
        visible={isImporting}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.loadingModal, { backgroundColor: theme.backgroundSecondary }]}>
            <ActivityIndicator size="large" color={theme.primaryAccent} />
            <ThemedText style={styles.loadingText}>{importStatus}</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.xs }}>
              this may take a moment...
            </ThemedText>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showResultsModal}
        transparent
        animationType="slide"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.resultsModal, { backgroundColor: theme.backgroundSecondary }]}>
            <View style={styles.resultsHeader}>
              <Feather name="check-circle" size={24} color={theme.primaryAccent} />
              <ThemedText type="h3" style={styles.resultsTitle}>import complete</ThemedText>
            </View>
            
            <ThemedText style={{ color: theme.textSecondary, marginBottom: Spacing.md }}>
              imported {importResults.conversations} conversations
            </ThemedText>

            {importResults.memories.length > 0 ? (
              <>
                <ThemedText type="small" style={[styles.memoriesLabel, { color: theme.textSecondary }]}>
                  {importResults.memories.length} things i learned about you:
                </ThemedText>
                <FlatList
                  data={importResults.memories}
                  keyExtractor={(item, index) => `${index}`}
                  style={styles.memoriesList}
                  renderItem={({ item }) => (
                    <View style={[styles.memoryItem, { borderColor: theme.border }]}>
                      <Feather name="check" size={14} color={theme.primaryAccent} />
                      <ThemedText style={styles.memoryText}>{item}</ThemedText>
                    </View>
                  )}
                />
              </>
            ) : (
              <ThemedText style={{ color: theme.textSecondary }}>
                no new insights extracted
              </ThemedText>
            )}

            <Pressable
              style={[styles.doneButton, { backgroundColor: theme.primaryAccent }]}
              onPress={() => setShowResultsModal(false)}
            >
              <ThemedText style={{ color: "#fff", fontWeight: "600" }}>done</ThemedText>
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
  section: {
    marginBottom: Spacing.lg,
    padding: 0,
    overflow: "hidden",
  },
  sectionTitle: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    fontWeight: "600",
  },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    fontWeight: "500",
  },
  optionGroup: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  optionLabel: {
    fontWeight: "500",
    marginBottom: Spacing.sm,
  },
  modeButtons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  modeButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  presetButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  presetButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  colorButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  colorButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  colorButtonSelected: {
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.5)",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingModal: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    minWidth: 200,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 16,
  },
  resultsModal: {
    margin: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    maxHeight: "80%",
    width: "90%",
  },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  resultsTitle: {
    fontWeight: "600",
  },
  memoriesLabel: {
    fontWeight: "500",
    marginBottom: Spacing.sm,
  },
  memoriesList: {
    maxHeight: 300,
  },
  memoryItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  memoryText: {
    flex: 1,
    fontSize: 14,
  },
  doneButton: {
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: "center",
  },
});
