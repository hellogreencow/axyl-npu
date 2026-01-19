import React, { useState } from "react";
import { View, StyleSheet, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useImportChatGPT } from "@/hooks/useConversations";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { SettingsStackParamList } from "@/navigation/SettingsStackNavigator";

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
        <Feather name={icon} size={18} color={destructive ? theme.destructive : theme.link} />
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

type NavigationProp = NativeStackNavigationProp<SettingsStackParamList, "Settings">;

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, isDark } = useTheme();
  const [isImporting, setIsImporting] = useState(false);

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
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const fileUri = result.assets[0].uri;
      const content = await FileSystem.readAsStringAsync(fileUri);
      const data = JSON.parse(content);

      const importResult = await importChatGPT.mutateAsync(data);

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Import Complete", `Successfully imported ${importResult.importedCount} conversations from ChatGPT.`);
    } catch (error) {
      console.error("Import error:", error);
      Alert.alert("Import Failed", "Could not import the file. Make sure it's a valid ChatGPT export (conversations.json).");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing["3xl"],
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      <Card elevation={1} style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          AI MODELS
        </ThemedText>
        
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("LocalModels");
          }}
          style={({ pressed }) => [
            styles.localModelsRow,
            { backgroundColor: pressed ? theme.backgroundTertiary : theme.backgroundSecondary }
          ]}
        >
          <View style={[styles.localModelIcon, { backgroundColor: theme.localIndicator + "20" }]}>
            <Feather name="cpu" size={22} color={theme.localIndicator} />
          </View>
          <View style={styles.localModelsInfo}>
            <ThemedText type="body" style={{ fontWeight: "600" }}>Local AI Models</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {downloadedModels.length > 0
                ? `${downloadedModels.length} downloaded${selectedModel ? ` • ${selectedModel.name} active` : ""}`
                : "Download models for offline AI"}
            </ThemedText>
          </View>
          <View style={styles.localModelsStatus}>
            {serviceStatus.isLoaded ? (
              <View style={[styles.loadedBadge, { backgroundColor: theme.localIndicator }]}>
                <Feather name="check" size={12} color="#FFFFFF" />
              </View>
            ) : null}
            <Feather name="chevron-right" size={20} color={theme.textSecondary} />
          </View>
        </Pressable>

        <View style={[styles.infoBox, { backgroundColor: theme.backgroundSecondary, marginTop: Spacing.md }]}>
          <View style={styles.infoHeader}>
            <View style={[styles.statusDot, { backgroundColor: theme.cloudIndicator }]} />
            <ThemedText type="body" style={{ fontWeight: "600" }}>Cloud Models (OpenRouter)</ThemedText>
          </View>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
            Access to 100+ AI models including GPT-4, Claude, Llama, Mistral, and more. Powered by Replit AI Integrations - no API key required.
          </ThemedText>
        </View>
      </Card>

      <Card elevation={1} style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          INTELLIGENCE
        </ThemedText>
        
        <SettingsRow
          icon="database"
          title="Memory"
          subtitle="View and manage what Jarvis remembers"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("Memory");
          }}
        />
        <SettingsRow
          icon="package"
          title="Plugins & Tools"
          subtitle="Extend Jarvis with additional capabilities"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("Plugins");
          }}
        />
        <SettingsRow
          icon="server"
          title="MCP Servers"
          subtitle="Connect to Model Context Protocol servers"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("MCPServers");
          }}
        />
      </Card>

      <Card elevation={1} style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          DATA MANAGEMENT
        </ThemedText>
        
        <SettingsRow
          icon="upload"
          title="Import ChatGPT Data"
          subtitle={isImporting ? "Importing..." : "Upload your conversations.json export"}
          onPress={handleImportChatGPT}
        />
      </Card>

      <Card elevation={1} style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          ABOUT
        </ThemedText>
        
        <SettingsRow
          icon="shield"
          title="Privacy First"
          subtitle="Your conversations are stored locally on your device"
        />
        <SettingsRow
          icon="info"
          title="Version"
          rightElement={<ThemedText type="small" style={{ color: theme.textSecondary }}>1.0.0</ThemedText>}
        />
      </Card>

      <View style={styles.footer}>
        <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
          Built with Replit AI Integrations
        </ThemedText>
      </View>
    </KeyboardAwareScrollViewCompat>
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
    marginBottom: Spacing.xl,
    padding: Spacing.lg,
  },
  sectionLabel: {
    fontWeight: "600",
    marginBottom: Spacing.lg,
    letterSpacing: 0.5,
  },
  infoBox: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
  infoHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.sm,
  },
  learnMoreLink: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.md,
  },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    marginHorizontal: -Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    fontWeight: "500",
  },
  footer: {
    marginTop: Spacing.xl,
    paddingVertical: Spacing.xl,
  },
  localModelsRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
  localModelIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  localModelsInfo: {
    flex: 1,
  },
  localModelsStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  loadedBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
