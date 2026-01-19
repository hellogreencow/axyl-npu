import React, { useState } from "react";
import { View, StyleSheet, Pressable, Alert, ScrollView } from "react-native";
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

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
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
      Alert.alert("Import Complete", `Successfully imported ${importResult.importedCount} conversations.`);
    } catch (error) {
      console.error("Import error:", error);
      Alert.alert("Import Failed", "Could not import the file. Make sure it's a valid ChatGPT export.");
    } finally {
      setIsImporting(false);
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

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: headerHeight + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
      ]}
    >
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
          icon="download"
          title="Import ChatGPT"
          subtitle={isImporting ? "Importing..." : "Import conversations.json"}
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
});
