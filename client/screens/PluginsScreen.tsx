import React, { useEffect, useState } from "react";
import { View, StyleSheet, Pressable, Switch, Alert, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { 
  Plugin, 
  getAllPlugins, 
  enablePlugin, 
  disablePlugin,
  initializePlugins 
} from "@/lib/pluginSystem";

export function PluginsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPlugins();
  }, []);

  const loadPlugins = async () => {
    setLoading(true);
    await initializePlugins();
    setPlugins(getAllPlugins());
    setLoading(false);
  };

  const togglePlugin = async (plugin: Plugin) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    if (plugin.enabled) {
      await disablePlugin(plugin.id);
    } else {
      await enablePlugin(plugin.id);
    }
    
    setPlugins(getAllPlugins());
  };

  const getSourceBadge = (source: Plugin["source"]) => {
    switch (source) {
      case "builtin":
        return { label: "Built-in", color: theme.localIndicator };
      case "imported":
        return { label: "Imported", color: theme.primaryAccent };
      case "mcp":
        return { label: "MCP", color: theme.infoText };
      default:
        return { label: "Unknown", color: theme.textSecondary };
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: insets.bottom + Spacing["3xl"],
        },
      ]}
    >
      <View style={styles.header}>
        <ThemedText type="title" style={{ fontSize: 28, fontWeight: "700" }}>
          Plugins & Tools
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
          Extend Jarvis with additional capabilities
        </ThemedText>
      </View>

      {loading ? (
        <Card elevation={1} style={styles.emptyCard}>
          <ThemedText type="body" style={{ color: theme.textSecondary }}>
            Loading plugins...
          </ThemedText>
        </Card>
      ) : (
        <>
          <Card elevation={1} style={styles.section}>
            <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              INSTALLED PLUGINS ({plugins.length})
            </ThemedText>

            {plugins.map((plugin, index) => {
              const badge = getSourceBadge(plugin.source);
              return (
                <View key={plugin.id}>
                  {index > 0 ? (
                    <View style={[styles.divider, { backgroundColor: theme.divider }]} />
                  ) : null}
                  <View style={styles.pluginRow}>
                    <View style={styles.pluginInfo}>
                      <View style={styles.pluginHeader}>
                        <ThemedText type="body" style={{ fontWeight: "600" }}>
                          {plugin.name}
                        </ThemedText>
                        <View style={[styles.badge, { backgroundColor: badge.color + "20" }]}>
                          <ThemedText type="small" style={{ color: badge.color, fontSize: 10 }}>
                            {badge.label}
                          </ThemedText>
                        </View>
                      </View>
                      <ThemedText 
                        type="small" 
                        style={{ color: theme.textSecondary, marginTop: 2 }}
                        numberOfLines={2}
                      >
                        {plugin.description}
                      </ThemedText>
                      <ThemedText 
                        type="small" 
                        style={{ color: theme.textTertiary, marginTop: 4 }}
                      >
                        {plugin.tools.length} tool{plugin.tools.length !== 1 ? "s" : ""}
                      </ThemedText>
                    </View>
                    <Switch
                      value={plugin.enabled}
                      onValueChange={() => togglePlugin(plugin)}
                      trackColor={{ 
                        false: theme.backgroundTertiary, 
                        true: theme.localIndicator + "60" 
                      }}
                      thumbColor={plugin.enabled ? theme.localIndicator : theme.textSecondary}
                    />
                  </View>
                </View>
              );
            })}
          </Card>

          <Card elevation={1} style={styles.section}>
            <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              AVAILABLE TOOLS
            </ThemedText>

            {plugins
              .filter(p => p.enabled)
              .flatMap(p => p.tools)
              .map((tool, index) => (
                <View key={tool.name}>
                  {index > 0 ? (
                    <View style={[styles.divider, { backgroundColor: theme.divider }]} />
                  ) : null}
                  <View style={styles.toolRow}>
                    <View style={[styles.toolIcon, { backgroundColor: theme.primaryAccent + "20" }]}>
                      <Feather name="terminal" size={16} color={theme.primaryAccent} />
                    </View>
                    <View style={styles.toolInfo}>
                      <ThemedText type="body" style={{ fontWeight: "500" }}>
                        {tool.name}
                      </ThemedText>
                      <ThemedText 
                        type="small" 
                        style={{ color: theme.textSecondary }}
                        numberOfLines={1}
                      >
                        {tool.description}
                      </ThemedText>
                    </View>
                  </View>
                </View>
              ))}

            {plugins.filter(p => p.enabled).flatMap(p => p.tools).length === 0 ? (
              <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center", padding: Spacing.lg }}>
                No tools enabled. Enable plugins above to add tools.
              </ThemedText>
            ) : null}
          </Card>

          <Card elevation={0} style={[styles.infoCard, { backgroundColor: theme.infoBackground }]}>
            <Feather name="info" size={16} color={theme.infoText} />
            <ThemedText type="small" style={{ color: theme.infoText, flex: 1, marginLeft: Spacing.sm }}>
              Jarvis can automatically use these tools during conversations to help with calculations, notes, reminders, and more.
            </ThemedText>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.screenPadding,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  section: {
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
  },
  sectionLabel: {
    fontWeight: "600",
    letterSpacing: 0.5,
    marginBottom: Spacing.md,
  },
  pluginRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  pluginInfo: {
    flex: 1,
    marginRight: Spacing.md,
  },
  pluginHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  toolRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  toolIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  toolInfo: {
    flex: 1,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  emptyCard: {
    padding: Spacing.xl,
    alignItems: "center",
  },
});
