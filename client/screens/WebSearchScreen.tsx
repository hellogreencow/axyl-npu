import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ScrollView, ActivityIndicator, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  FadeIn,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

interface AIResearchResponse {
  query: string;
  answer: string;
  sources: SearchResult[];
  scrapedCount: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function WebSearchScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [result, setResult] = useState<AIResearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleSearch = async () => {
    if (!query.trim() || isSearching) return;

    setIsSearching(true);
    setError(null);
    setResult(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const response = await apiRequest("POST", "/api/ai-web-research", {
        query: query.trim(),
      });

      const data = await response.json();

      if (data.error) {
        setError(data.error);
      } else {
        setResult(data);
      }
    } catch (err) {
      console.error("Search error:", err);
      setError("Failed to search. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  const openUrl = (url: string) => {
    Linking.openURL(url);
  };

  const canSearch = query.trim().length > 0 && !isSearching;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing["3xl"],
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={[styles.iconContainer, { backgroundColor: theme.primaryAccent }]}>
          <Feather name="globe" size={28} color="#FFFFFF" />
        </View>
        <ThemedText type="h2" style={styles.title}>
          Web Search
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
          Search the web and get AI-powered answers
        </ThemedText>
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
        <Feather name="search" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          value={query}
          onChangeText={setQuery}
          placeholder="Ask anything..."
          placeholderTextColor={theme.textTertiary}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
          testID="web-search-input"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery("")}>
            <Feather name="x" size={18} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <AnimatedPressable
        onPress={handleSearch}
        onPressIn={() => {
          if (canSearch) scale.value = withSpring(0.95, { damping: 15, stiffness: 200 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 15, stiffness: 200 });
        }}
        disabled={!canSearch}
        style={[
          styles.searchButton,
          { backgroundColor: canSearch ? theme.primaryAccent : theme.backgroundSecondary },
          animatedStyle,
        ]}
        testID="web-search-button"
      >
        {isSearching ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Feather name="search" size={20} color={canSearch ? "#FFFFFF" : theme.textTertiary} />
        )}
        <ThemedText
          type="body"
          style={{ color: canSearch ? "#FFFFFF" : theme.textTertiary, fontWeight: "600", marginLeft: Spacing.sm }}
        >
          {isSearching ? "Researching..." : "Search the Web"}
        </ThemedText>
      </AnimatedPressable>

      {error ? (
        <Animated.View entering={FadeIn} style={[styles.errorContainer, { backgroundColor: theme.errorBackground }]}>
          <Feather name="alert-circle" size={20} color={theme.error} />
          <ThemedText type="body" style={{ color: theme.error, marginLeft: Spacing.sm }}>
            {error}
          </ThemedText>
        </Animated.View>
      ) : null}

      {result ? (
        <Animated.View entering={FadeIn} style={styles.resultContainer}>
          <View style={[styles.answerCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
            <View style={styles.answerHeader}>
              <View style={[styles.aiIcon, { backgroundColor: theme.primaryAccent + "15" }]}>
                <Feather name="zap" size={16} color={theme.primaryAccent} />
              </View>
              <View style={styles.answerHeaderText}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>
                  AI Answer
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.textTertiary }}>
                  {result.scrapedCount} sources analyzed
                </ThemedText>
              </View>
            </View>
            <ThemedText type="body" style={styles.answerText}>
              {result.answer}
            </ThemedText>
          </View>

          {result.sources.length > 0 ? (
            <View style={styles.sourcesSection}>
              <ThemedText type="body" style={{ fontWeight: "600", marginBottom: Spacing.md }}>
                Sources
              </ThemedText>
              {result.sources.map((source, index) => (
                <Pressable
                  key={index}
                  onPress={() => openUrl(source.url)}
                  style={[styles.sourceCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
                >
                  <View style={styles.sourceHeader}>
                    <View style={[styles.sourceFavicon, { backgroundColor: theme.primaryAccent + "15" }]}>
                      <Feather name="globe" size={12} color={theme.primaryAccent} />
                    </View>
                    <ThemedText type="small" style={[styles.sourceUrl, { color: theme.textSecondary }]}>
                      {(() => { try { return new URL(source.url).hostname.replace("www.", ""); } catch { return source.url; } })()}
                    </ThemedText>
                    <Feather name="arrow-up-right" size={14} color={theme.textTertiary} style={{ marginLeft: "auto" }} />
                  </View>
                  <ThemedText type="body" style={styles.sourceTitle}>
                    {source.title}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, lineHeight: 20 }}>
                    {source.snippet}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      {!result && !isSearching && !error ? (
        <View style={styles.suggestions}>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.md }}>
            Try searching for:
          </ThemedText>
          {["Latest AI news 2025", "Best programming languages", "How does blockchain work?"].map((suggestion) => (
            <Pressable
              key={suggestion}
              onPress={() => setQuery(suggestion)}
              style={[styles.suggestionChip, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
            >
              <Feather name="trending-up" size={14} color={theme.textSecondary} />
              <ThemedText type="small" style={{ marginLeft: Spacing.xs }}>
                {suggestion}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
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
  header: {
    alignItems: "center",
    marginBottom: Spacing["2xl"],
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  title: {
    marginBottom: Spacing.sm,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    height: 52,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  searchButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 52,
    borderRadius: BorderRadius.full,
    marginBottom: Spacing.xl,
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.lg,
  },
  resultContainer: {
    gap: Spacing.lg,
  },
  answerCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  answerHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  aiIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  answerHeaderText: {
    flex: 1,
  },
  answerText: {
    lineHeight: 26,
  },
  sourcesSection: {
    marginTop: Spacing.md,
  },
  sourceCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  sourceHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  sourceFavicon: {
    width: 24,
    height: 24,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  sourceUrl: {
    flex: 1,
  },
  sourceTitle: {
    fontWeight: "600",
    marginBottom: Spacing.xs,
    lineHeight: 22,
  },
  suggestions: {
    alignItems: "center",
    marginTop: Spacing.xl,
  },
  suggestionChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
});
