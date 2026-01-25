import React from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface AITool {
  id: string;
  name: string;
  description: string;
  icon: keyof typeof Feather.glyphMap;
  examples: string[];
}

const BUILT_IN_TOOLS: AITool[] = [
  {
    id: "generate_image",
    name: "Image Generation",
    description: "Creates images from text descriptions. The AI automatically uses this when you ask for visual content.",
    icon: "image",
    examples: [
      "Draw me a sunset over mountains",
      "Create a logo for my bakery",
      "Generate a cute cartoon cat",
    ],
  },
  {
    id: "web_search",
    name: "Web Search",
    description: "Searches the internet for current information. The AI uses this for time-sensitive queries.",
    icon: "globe",
    examples: [
      "What's the weather in Tokyo?",
      "Latest news about AI",
      "Who won the game last night?",
    ],
  },
];

export function AIToolsScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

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
        <ThemedText type="h2">AI Tools</ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
          Axyl automatically decides when to use these tools based on your request
        </ThemedText>
      </View>

      <Card elevation={1} style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          BUILT-IN TOOLS
        </ThemedText>

        {BUILT_IN_TOOLS.map((tool, index) => (
          <View key={tool.id}>
            {index > 0 ? (
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
            ) : null}
            <View style={styles.toolRow}>
              <View style={[styles.toolIcon, { backgroundColor: theme.primaryAccent + "20" }]}>
                <Feather name={tool.icon} size={20} color={theme.primaryAccent} />
              </View>
              <View style={styles.toolInfo}>
                <View style={styles.toolHeader}>
                  <ThemedText type="body" style={{ fontWeight: "600" }}>
                    {tool.name}
                  </ThemedText>
                  <View style={[styles.statusBadge, { backgroundColor: theme.localIndicator + "20" }]}>
                    <View style={[styles.statusDot, { backgroundColor: theme.localIndicator }]} />
                    <ThemedText type="small" style={{ color: theme.localIndicator, fontSize: 10 }}>
                      Active
                    </ThemedText>
                  </View>
                </View>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 4 }}>
                  {tool.description}
                </ThemedText>
                <View style={styles.examplesContainer}>
                  <ThemedText type="small" style={{ color: theme.textTertiary, fontStyle: "italic" }}>
                    Try: "{tool.examples[0]}"
                  </ThemedText>
                </View>
              </View>
            </View>
          </View>
        ))}
      </Card>

      <View style={[styles.infoCard, { backgroundColor: theme.infoBackground }]}>
        <Feather name="zap" size={16} color={theme.infoText} />
        <View style={{ flex: 1, marginLeft: Spacing.sm }}>
          <ThemedText type="small" style={{ color: theme.infoText, fontWeight: "600" }}>
            How it works
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.infoText, marginTop: Spacing.xs }}>
            Just chat naturally. Axyl analyzes your message and automatically chooses the right tool. No setup needed.
          </ThemedText>
        </View>
      </View>

      <View style={[styles.infoCard, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="credit-card" size={16} color={theme.textSecondary} />
        <View style={{ flex: 1, marginLeft: Spacing.sm }}>
          <ThemedText type="small" style={{ color: theme.textSecondary, fontWeight: "600" }}>
            Credit Usage
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.textTertiary, marginTop: Spacing.xs }}>
            Chat and search are billed by tokens used. Image generation has a flat rate per image.
          </ThemedText>
        </View>
      </View>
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
  toolRow: {
    flexDirection: "row",
    paddingVertical: Spacing.md,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  toolInfo: {
    flex: 1,
  },
  toolHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  examplesContainer: {
    marginTop: Spacing.sm,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
});
