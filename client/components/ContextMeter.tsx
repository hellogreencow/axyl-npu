import React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { formatTokenCount, getContextPercentage, SUMMARIZE_THRESHOLD } from "@/lib/tokenCounter";

interface ContextMeterProps {
  currentTokens: number;
  contextLimit: number;
  onSummarize?: () => void;
  isSummarizing?: boolean;
}

export function ContextMeter({ currentTokens, contextLimit, onSummarize, isSummarizing }: ContextMeterProps) {
  const { theme } = useTheme();
  const percentage = getContextPercentage(currentTokens, contextLimit);
  const isNearLimit = percentage >= SUMMARIZE_THRESHOLD * 100;
  const isCritical = percentage >= 90;

  const getBarColor = () => {
    if (isCritical) return "#EF4444";
    if (isNearLimit) return "#F59E0B";
    return theme.primaryAccent;
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundSecondary }]}>
      <View style={styles.header}>
        <View style={styles.labelRow}>
          <Feather name="database" size={12} color={theme.textSecondary} />
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            Context
          </ThemedText>
        </View>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {formatTokenCount(currentTokens)} / {formatTokenCount(contextLimit)}
        </ThemedText>
      </View>
      <View style={[styles.barBackground, { backgroundColor: theme.backgroundRoot }]}>
        <View 
          style={[
            styles.barFill, 
            { 
              width: `${Math.min(percentage, 100)}%`,
              backgroundColor: getBarColor(),
            }
          ]} 
        />
      </View>
      {isNearLimit && onSummarize ? (
        <Pressable 
          onPress={onSummarize} 
          disabled={isSummarizing}
          style={[styles.summarizeButton, { backgroundColor: theme.primaryAccent }]}
        >
          <Feather 
            name={isSummarizing ? "loader" : "minimize-2"} 
            size={12} 
            color="#FFFFFF" 
          />
          <ThemedText type="small" style={styles.summarizeText}>
            {isSummarizing ? "Summarizing..." : "Summarize"}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    gap: Spacing.xs,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  barBackground: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 2,
  },
  summarizeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.xs,
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  summarizeText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
});
