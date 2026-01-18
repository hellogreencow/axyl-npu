import React, { useState } from "react";
import { View, StyleSheet, Pressable, Alert, Platform, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useImportChatGPT } from "@/hooks/useConversations";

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

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, isDark } = useTheme();
  const [isImporting, setIsImporting] = useState(false);

  const importChatGPT = useImportChatGPT();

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

  const handleOpenAppleDocs = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (Platform.OS !== "web") {
      Linking.openURL("https://developer.apple.com/documentation/FoundationModels");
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
        
        <View style={[styles.infoBox, { backgroundColor: theme.backgroundSecondary }]}>
          <View style={styles.infoHeader}>
            <View style={[styles.statusDot, { backgroundColor: theme.cloudIndicator }]} />
            <ThemedText type="body" style={{ fontWeight: "600" }}>Cloud Models (OpenRouter)</ThemedText>
          </View>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
            Access to 100+ AI models including GPT-4, Claude, Llama, Mistral, and more. Powered by Replit AI Integrations - no API key required.
          </ThemedText>
        </View>

        <View style={[styles.infoBox, { backgroundColor: theme.backgroundSecondary, marginTop: Spacing.md }]}>
          <View style={styles.infoHeader}>
            <View style={[styles.statusDot, { backgroundColor: theme.localIndicator }]} />
            <ThemedText type="body" style={{ fontWeight: "600" }}>Local Model (iOS 26+)</ThemedText>
          </View>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
            Apple Foundation Models enable fully offline, on-device AI. Requires iOS 26+ and Apple Intelligence-compatible device (iPhone 15 Pro+).
          </ThemedText>
          <Pressable onPress={handleOpenAppleDocs} style={styles.learnMoreLink}>
            <ThemedText type="small" style={{ color: theme.link }}>
              Learn more about Apple Foundation Models
            </ThemedText>
            <Feather name="external-link" size={14} color={theme.link} style={{ marginLeft: Spacing.xs }} />
          </Pressable>
        </View>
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
});
