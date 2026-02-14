import React, { useState, useMemo, useCallback, useEffect } from "react";
import { Text, View, StyleSheet, Linking, TextStyle, Pressable, ScrollView, Dimensions, Platform, Alert } from "react-native";
import { Image } from "expo-image";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  interpolate,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import { useVideoPlayer, VideoView } from "expo-video";
import Svg, { Path, Line, Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

interface MarkdownTextProps {
  children: string;
  style?: TextStyle;
  onImagePress?: (imageUrl: string) => void;
  selectable?: boolean;
}

const screenWidth = Dimensions.get("window").width;
const mediaMaxWidth = Math.min(screenWidth - 80, 500);
const mediaHeight = Math.round(mediaMaxWidth * 0.75);
const videoAspect = 9 / 16;
const videoHeight = Math.round(mediaMaxWidth * videoAspect);

function resolveUrl(url: string): string {
  if (url.startsWith("/")) {
    return `${getApiUrl()}${url}`;
  }
  return url;
}

const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

function SkeletonLoader({ width, height }: { width: number; height: number }) {
  const { isDark } = useTheme();
  const shimmer = useSharedValue(0);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, []);

  const baseColor = isDark ? "#1A1A1A" : "#E8E8E8";
  const highlightColor = isDark ? "#2A2A2A" : "#F5F5F5";
  const accentGlow = isDark
    ? "rgba(196, 160, 82, 0.06)"
    : "rgba(139, 105, 20, 0.04)";

  const animatedStyle = useAnimatedStyle(() => {
    const translateX = interpolate(shimmer.value, [0, 1], [-200, 200]);
    return { transform: [{ translateX }] };
  });

  return (
    <View style={{ width, height, backgroundColor: baseColor, borderRadius: BorderRadius.md, overflow: "hidden" }}>
      <View style={skeletonStyles.iconRow}>
        <Feather name="image" size={28} color={isDark ? "#333" : "#CCC"} />
      </View>
      <AnimatedLinearGradient
        colors={[baseColor, highlightColor, accentGlow, highlightColor, baseColor]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={[StyleSheet.absoluteFill, animatedStyle, { width: 600 }]}
      />
    </View>
  );
}

function VideoSkeleton({ width, height }: { width: number; height: number }) {
  const { isDark } = useTheme();
  const shimmer = useSharedValue(0);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, []);

  const baseColor = isDark ? "#1A1A1A" : "#E8E8E8";
  const highlightColor = isDark ? "#2A2A2A" : "#F5F5F5";
  const accentGlow = isDark
    ? "rgba(196, 160, 82, 0.06)"
    : "rgba(139, 105, 20, 0.04)";

  const animatedStyle = useAnimatedStyle(() => {
    const translateX = interpolate(shimmer.value, [0, 1], [-200, 200]);
    return { transform: [{ translateX }] };
  });

  return (
    <View style={{ width, height, backgroundColor: baseColor, borderRadius: BorderRadius.md, overflow: "hidden" }}>
      <View style={skeletonStyles.iconRow}>
        <Feather name="play-circle" size={36} color={isDark ? "#333" : "#CCC"} />
      </View>
      <AnimatedLinearGradient
        colors={[baseColor, highlightColor, accentGlow, highlightColor, baseColor]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={[StyleSheet.absoluteFill, animatedStyle, { width: 600 }]}
      />
    </View>
  );
}

function InlineMediaImage({ uri, onPress }: { uri: string; onPress?: (url: string) => void }) {
  const { theme, isDark } = useTheme();
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const resolved = resolveUrl(uri);

  const handleSaveImage = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (Platform.OS === "web") {
        Linking.openURL(resolved);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setIsSaving(false);
        return;
      }

      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission needed", "Allow access to save images to your library.");
        setIsSaving(false);
        return;
      }

      const filename = `axyl_image_${Date.now()}.png`;
      const fileUri = `${FileSystem.cacheDirectory}${filename}`;
      if (resolved.startsWith("data:image")) {
        const base64Data = resolved.split(",")[1];
        await FileSystem.writeAsStringAsync(fileUri, base64Data, {
          encoding: FileSystem.EncodingType.Base64,
        });
      } else {
        await FileSystem.downloadAsync(resolved, fileUri);
      }
      await MediaLibrary.saveToLibraryAsync(fileUri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.error("Save image error:", err);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSaving(false);
    }
  }, [resolved, isSaving]);

  if (hasError) {
    return (
      <View style={[styles.imageContainer, { width: mediaMaxWidth, height: mediaHeight }]}>
        <View style={[skeletonStyles.errorBox, { width: mediaMaxWidth, height: mediaHeight, backgroundColor: theme.backgroundSecondary }]}>
          <Feather name="image" size={24} color={theme.textSecondary} />
          <Text style={{ color: theme.textSecondary, marginTop: Spacing.xs, fontSize: 13 }}>
            {"Failed to load image"}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ marginVertical: Spacing.sm }}>
      <Pressable
        onPress={() => onPress?.(resolved)}
        style={[styles.imageContainer, { width: mediaMaxWidth, height: mediaHeight, overflow: "hidden", borderRadius: BorderRadius.md }]}
      >
        {!isLoaded ? (
          <View style={StyleSheet.absoluteFill}>
            <SkeletonLoader width={mediaMaxWidth} height={mediaHeight} />
          </View>
        ) : null}
        <Image
          source={{ uri: resolved }}
          style={{ width: mediaMaxWidth, height: mediaHeight, borderRadius: BorderRadius.md }}
          contentFit="cover"
          transition={300}
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
        />
      </Pressable>
      {isLoaded ? (
        <Pressable
          onPress={handleSaveImage}
          style={[
            videoSaveStyles.button,
            { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)" },
          ]}
        >
          <Feather name={isSaving ? "loader" : "download"} size={14} color={theme.textSecondary} />
          <Text style={[videoSaveStyles.text, { color: theme.textSecondary }]}>
            {isSaving ? "Saving..." : "Save image"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function isVideoLink(url: string): boolean {
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return true;
  if (/generativelanguage\.googleapis\.com/i.test(url)) return true;
  if (/storage\.googleapis\.com/i.test(url)) return true;
  return false;
}

function InlineVideoPlayer({ uri }: { uri: string }) {
  const { theme, isDark } = useTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const resolved = resolveUrl(uri);

  const player = useVideoPlayer(resolved, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    const subscription = player.addListener("statusChange", (payload: { status: string }) => {
      if (payload.status === "readyToPlay") {
        setIsLoading(false);
        setHasError(false);
      } else if (payload.status === "error") {
        setIsLoading(false);
        setHasError(true);
      }
    });
    return () => { subscription.remove(); };
  }, [player]);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setHasError(false);
    player.replace({ uri: resolved });
  }, [player, resolved]);

  const handleSaveVideo = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (Platform.OS === "web") {
        Linking.openURL(resolved);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setIsSaving(false);
        return;
      }

      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission needed", "Allow access to save videos to your library.");
        setIsSaving(false);
        return;
      }

      const filename = `axyl_video_${Date.now()}.mp4`;
      const fileUri = `${FileSystem.cacheDirectory}${filename}`;
      const download = await FileSystem.downloadAsync(resolved, fileUri);

      await MediaLibrary.saveToLibraryAsync(download.uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.error("Save video error:", err);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSaving(false);
    }
  }, [resolved, isSaving]);

  if (hasError) {
    return (
      <View style={[skeletonStyles.errorBox, { width: mediaMaxWidth, height: videoHeight, backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="alert-circle" size={24} color={theme.textSecondary} />
        <Text style={{ color: theme.textSecondary, marginTop: Spacing.xs, fontSize: 13 }}>
          {"Video failed to load"}
        </Text>
        <Pressable onPress={handleRetry} style={[skeletonStyles.retryBtn, { backgroundColor: theme.primaryAccent }]}>
          <Text style={{ color: "#FFFFFF", fontSize: 13 }}>{"Retry"}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ width: mediaMaxWidth, marginVertical: Spacing.sm }}>
      <View style={{ width: mediaMaxWidth, height: videoHeight }}>
        {isLoading ? (
          <View style={StyleSheet.absoluteFill}>
            <VideoSkeleton width={mediaMaxWidth} height={videoHeight} />
          </View>
        ) : null}
        <VideoView
          player={player}
          style={[
            { width: mediaMaxWidth, height: videoHeight, borderRadius: BorderRadius.md },
            isLoading ? { opacity: 0, position: "absolute" } : undefined,
          ]}
          allowsFullscreen
          allowsPictureInPicture
        />
      </View>
      {!isLoading ? (
        <Pressable
          onPress={handleSaveVideo}
          style={[
            videoSaveStyles.button,
            { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)" },
          ]}
        >
          <Feather name={isSaving ? "loader" : "download"} size={14} color={theme.textSecondary} />
          <Text style={[videoSaveStyles.text, { color: theme.textSecondary }]}>
            {isSaving ? "Saving..." : "Save video"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const videoSaveStyles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  text: {
    fontSize: 13,
  },
});

function SourceCards({ sources }: { sources: Array<{ title: string; url: string; source: string; image?: string; time?: string }> }) {
  const { theme, isDark } = useTheme();
  
  const formatTime = (timeStr: string): string => {
    if (!timeStr) return '';
    try {
      const date = new Date(timeStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  };

  const getFaviconUrl = (url: string): string => {
    try {
      const hostname = new URL(url).hostname;
      return `https://www.google.com/s2/favicons?domain=${hostname}&sz=32`;
    } catch {
      return '';
    }
  };

  return (
    <ScrollView 
      horizontal 
      showsHorizontalScrollIndicator={false}
      style={{ marginVertical: Spacing.sm }}
      contentContainerStyle={{ gap: Spacing.sm, paddingRight: Spacing.sm }}
    >
      {sources.map((source, i) => (
        <Pressable
          key={i}
          onPress={() => Linking.openURL(source.url)}
          style={[
            sourceCardStyles.card,
            { 
              backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
              borderColor: isDark ? '#2a2a2a' : '#e5e5e5',
            }
          ]}
        >
          {source.image ? (
            <Image 
              source={{ uri: source.image }} 
              style={sourceCardStyles.cardImage}
              contentFit="cover"
            />
          ) : (
            <View style={[sourceCardStyles.cardImagePlaceholder, { backgroundColor: isDark ? '#222' : '#eee' }]}>
              <Feather name="globe" size={20} color={theme.textSecondary} />
            </View>
          )}
          <View style={sourceCardStyles.cardContent}>
            <View style={sourceCardStyles.sourceRow}>
              <Image 
                source={{ uri: getFaviconUrl(source.url) }}
                style={sourceCardStyles.favicon}
              />
              <Text style={[sourceCardStyles.sourceName, { color: theme.textSecondary }]} numberOfLines={1}>
                {source.source}
              </Text>
            </View>
            <Text style={[sourceCardStyles.cardTitle, { color: theme.text }]} numberOfLines={2}>
              {source.title}
            </Text>
            {source.time ? (
              <Text style={[sourceCardStyles.cardTime, { color: theme.textTertiary }]}>
                {formatTime(source.time)}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const sourceCardStyles = StyleSheet.create({
  card: {
    width: 200,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  cardImage: {
    width: '100%' as any,
    height: 100,
  },
  cardImagePlaceholder: {
    width: '100%' as any,
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    padding: 10,
    gap: 4,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  favicon: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  sourceName: {
    fontSize: 12,
    flex: 1,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
  cardTime: {
    fontSize: 11,
    marginTop: 2,
  },
});

function PriceChartComponent({ chartData }: { chartData: any }) {
  const { theme, isDark } = useTheme();
  const { symbol, currentPrice, priceChange, percentChange, isUp, dataPoints, high, low, period } = chartData;

  const chartWidth = screenWidth - 80;
  const chartHeight = 200;
  const padding = { top: 16, right: 16, bottom: 24, left: 16 };
  const plotWidth = chartWidth - padding.left - padding.right;
  const plotHeight = chartHeight - padding.top - padding.bottom;

  const prices = dataPoints.map((p: any) => p.p);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const range = maxP - minP || 1;

  const points = dataPoints.map((p: any, i: number) => {
    const x = padding.left + (i / Math.max(dataPoints.length - 1, 1)) * plotWidth;
    const y = padding.top + plotHeight - ((p.p - minP) / range) * plotHeight;
    return `${x},${y}`;
  });

  const lineColor = isUp ? '#22c55e' : '#ef4444';

  const firstX = padding.left;
  const lastX = padding.left + plotWidth;
  const bottomY = padding.top + plotHeight;
  const fillPath = `M ${points.join(' L ')} L ${lastX},${bottomY} L ${firstX},${bottomY} Z`;
  const linePath = `M ${points.join(' L ')}`;

  const formatPrice = (p: number) => {
    if (p >= 1000) return `$${p.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (p >= 1) return `$${p.toFixed(2)}`;
    return `$${p.toFixed(6)}`;
  };

  const periodLabels: Record<string, string> = { '1d': '24h', '5d': '5 days', '1mo': '1 month', '3mo': '3 months', '6mo': '6 months', '1y': '1 year' };
  const lastPoint = points[points.length - 1];
  const lastParts = lastPoint ? lastPoint.split(',') : ['0', '0'];

  return (
    <View style={{ marginVertical: Spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: Spacing.xs }}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{symbol}</Text>
        <Text style={{ color: theme.textSecondary, fontSize: 13, marginLeft: Spacing.xs }}>{periodLabels[period] || period}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: Spacing.sm }}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '700' }}>{formatPrice(currentPrice)}</Text>
        <Text style={{ color: lineColor, fontSize: 14, fontWeight: '600', marginLeft: Spacing.xs }}>
          {isUp ? '+' : ''}{priceChange} ({isUp ? '+' : ''}{percentChange}%)
        </Text>
      </View>
      <Svg width={chartWidth} height={chartHeight}>
        <Defs>
          <SvgLinearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={lineColor} stopOpacity="0.2" />
            <Stop offset="1" stopColor={lineColor} stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        {[0, 0.25, 0.5, 0.75, 1].map((frac, i) => {
          const y = padding.top + plotHeight * (1 - frac);
          return <Line key={i} x1={padding.left} y1={y} x2={chartWidth - padding.right} y2={y} stroke={isDark ? '#333' : '#e5e7eb'} strokeWidth={0.5} />;
        })}
        <Path d={fillPath} fill="url(#chartGrad)" />
        <Path d={linePath} stroke={lineColor} strokeWidth={2} fill="none" />
        <Circle cx={parseFloat(lastParts[0])} cy={parseFloat(lastParts[1])} r={3} fill={lineColor} />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
        <Text style={{ color: theme.textSecondary, fontSize: 11 }}>L: {formatPrice(low)}</Text>
        <Text style={{ color: theme.textSecondary, fontSize: 11 }}>H: {formatPrice(high)}</Text>
      </View>
    </View>
  );
}

function extractThinkingAndAnswer(text: string): { thinking: string | null; answer: string } {
  const thinkingMatch = text.match(/<thinking>([\s\S]*?)<\/thinking>/);
  const answerMatch = text.match(/<answer>([\s\S]*?)<\/answer>/);
  
  const thinking = thinkingMatch ? thinkingMatch[1].trim() : null;
  
  if (answerMatch) {
    return { thinking, answer: answerMatch[1].trim() };
  }
  
  let answer = text.replace(/<thinking>[\s\S]*?<\/thinking>/g, '').trim();
  answer = answer.replace(/<\/?answer>/g, '').trim();
  
  return { thinking, answer };
}

function CodeBlockHeader({ lang, code, isDark, theme }: { lang: string; code: string; isDark: boolean; theme: any }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(async () => {
    await Clipboard.setStringAsync(code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [code]);

  return (
    <View style={[styles.codeHeader, { borderBottomColor: isDark ? "#333" : "#e1e4e8" }]}>
      <Text style={[styles.codeLang, { color: theme.textSecondary }]}>
        {lang || "code"}
      </Text>
      <Pressable onPress={handleCopy} hitSlop={8}>
        <Feather 
          name={copied ? "check" : "copy"} 
          size={14} 
          color={copied ? theme.primaryAccent : theme.textSecondary} 
        />
      </Pressable>
    </View>
  );
}

function MarkdownTextComponent({ children, style, onImagePress, selectable }: MarkdownTextProps) {
  const { theme, isDark } = useTheme();
  const [showThinking, setShowThinking] = useState(false);
  
  const { thinking, answer } = useMemo(() => extractThinkingAndAnswer(children), [children]);

  const parseTable = (tableText: string): React.ReactNode => {
    const lines = tableText.trim().split('\n').filter(line => line.trim());
    if (lines.length < 2) return null;
    
    const parseRow = (row: string): string[] => {
      return row.split('|').map(cell => cell.trim()).filter((_, i, arr) => i > 0 && i < arr.length);
    };
    
    const headers = parseRow(lines[0]);
    const dataRows = lines.slice(2).map(parseRow);
    
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableContainer}>
        <View style={[styles.table, { borderColor: theme.border }]}>
          <View style={[styles.tableRow, styles.tableHeader, { backgroundColor: theme.backgroundSecondary }]}>
            {headers.map((header, i) => (
              <View key={i} style={[styles.tableCell, { borderColor: theme.border }]}>
                <Text style={[styles.tableHeaderText, { color: theme.text }]}>{header}</Text>
              </View>
            ))}
          </View>
          {dataRows.map((row, rowIndex) => (
            <View key={rowIndex} style={[styles.tableRow, { backgroundColor: rowIndex % 2 === 0 ? 'transparent' : theme.backgroundSecondary }]}>
              {row.map((cell, cellIndex) => (
                <View key={cellIndex} style={[styles.tableCell, { borderColor: theme.border }]}>
                  <Text style={[styles.tableCellText, { color: theme.text }]}>{cell}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    );
  };

  const parseContent = (text: string): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = 0;

    const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g;
    const tableRegex = /(\|[^\n]+\|\n\|[-:\s|]+\|\n(?:\|[^\n]+\|\n?)+)/g;
    const mediaRegex = /!\[([^\]]*)\]\(([^)]+)\)|\[([Vv][Ii][Dd][Ee][Oo]|PriceChart|Sources)\]\(([^)]+)\)/g;
    
    const codeBlocks: { start: number; end: number; lang: string; code: string }[] = [];
    const tables: { start: number; end: number; content: string }[] = [];
    
    let codeMatch;
    while ((codeMatch = codeBlockRegex.exec(text)) !== null) {
      codeBlocks.push({
        start: codeMatch.index,
        end: codeMatch.index + codeMatch[0].length,
        lang: codeMatch[1] || "",
        code: codeMatch[2].trim(),
      });
    }
    
    let tableMatch;
    while ((tableMatch = tableRegex.exec(text)) !== null) {
      const isInsideCode = codeBlocks.some(block => tableMatch!.index >= block.start && tableMatch!.index < block.end);
      if (!isInsideCode) {
        tables.push({
          start: tableMatch.index,
          end: tableMatch.index + tableMatch[0].length,
          content: tableMatch[0],
        });
      }
    }
    
    const allBlocks = [
      ...codeBlocks.map(b => ({ ...b, type: 'code' as const })),
      ...tables.map(b => ({ ...b, type: 'table' as const })),
    ].sort((a, b) => a.start - b.start);
    
    let currentPos = 0;
    
    for (const block of allBlocks) {
      if (currentPos < block.start) {
        const segment = text.slice(currentPos, block.start);
        if (segment.trim()) {
          elements.push(...parseTextSegment(segment, key, style, theme, mediaRegex, onImagePress, selectable));
          key += 10;
        }
      }
      
      if (block.type === 'code') {
        elements.push(
          <View key={key++} style={[styles.codeBlock, { backgroundColor: isDark ? "#1a1a1a" : "#f6f8fa" }]}>
            <CodeBlockHeader lang={block.lang} code={block.code} isDark={isDark} theme={theme} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.codeScroll}>
              <Text selectable={selectable} style={[styles.codeText, { color: isDark ? "#e6e6e6" : "#24292e" }]}>
                {block.code}
              </Text>
            </ScrollView>
          </View>
        );
      } else if (block.type === 'table') {
        const tableElement = parseTable(block.content);
        if (tableElement) {
          elements.push(<View key={key++}>{tableElement}</View>);
        }
      }
      
      currentPos = block.end;
    }
    
    if (currentPos < text.length) {
      const segment = text.slice(currentPos);
      if (segment.trim()) {
        elements.push(...parseTextSegment(segment, key, style, theme, mediaRegex, onImagePress, selectable));
      }
    }

    return elements.length > 0 ? elements : [<Text key={0} selectable={selectable} style={style}>{text}</Text>];
  };
  
  const parseTextSegment = (segment: string, startKey: number, textStyle: TextStyle | undefined, themeColors: typeof theme, mediaRegex: RegExp, imageHandler?: (url: string) => void, isSelectable?: boolean): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = startKey;
    
    const localMediaRegex = new RegExp(mediaRegex.source, mediaRegex.flags);
    const parts: { type: "text" | "image" | "video" | "chart" | "sources"; content: string; alt?: string }[] = [];
    let lastIndex = 0;
    let match;

    while ((match = localMediaRegex.exec(segment)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", content: segment.slice(lastIndex, match.index) });
      }
      if (match[1] !== undefined) {
        parts.push({ type: "image", content: match[2], alt: match[1] });
      } else if (match[3] !== undefined) {
        const url = match[4];
        if (match[3] === 'PriceChart' && url.startsWith('chart:')) {
          const b64 = url.slice(6);
          parts.push({ type: "chart", content: b64 });
        } else if (match[3] === 'Sources' && url.startsWith('sources:')) {
          const b64 = url.slice(8);
          parts.push({ type: 'sources', content: b64 });
        } else if (isVideoLink(url)) {
          parts.push({ type: "video", content: url });
        } else {
          parts.push({ type: "text", content: match[0] });
        }
      }
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < segment.length) {
      parts.push({ type: "text", content: segment.slice(lastIndex) });
    }

    for (const part of parts) {
      if (part.type === "image") {
        elements.push(
          <InlineMediaImage key={key++} uri={part.content} onPress={imageHandler} />
        );
      } else if (part.type === "video") {
        elements.push(
          <InlineVideoPlayer key={key++} uri={part.content} />
        );
      } else if (part.type === "chart") {
        try {
          const decoded = atob(part.content);
          const chartData = JSON.parse(decoded);
          elements.push(<PriceChartComponent key={key++} chartData={chartData} />);
        } catch (e) {
        }
      } else if (part.type === 'sources') {
        try {
          const decoded = atob(part.content);
          const sourcesData = JSON.parse(decoded);
          elements.push(<SourceCards key={key++} sources={sourcesData} />);
        } catch (e) {
        }
      } else {
        const textContent = part.content;
        if (textContent.trim()) {
          const lines = textContent.split('\n');
          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine) continue;
            
            const h3Match = trimmedLine.match(/^###\s+(.+)$/);
            const h2Match = trimmedLine.match(/^##\s+(.+)$/);
            const h1Match = trimmedLine.match(/^#\s+(.+)$/);
            
            if (h3Match) {
              elements.push(
                <Text key={key++} selectable={isSelectable} style={[textStyle, styles.heading3, { color: themeColors.text }]}>
                  {h3Match[1]}
                </Text>
              );
            } else if (h2Match) {
              elements.push(
                <Text key={key++} selectable={isSelectable} style={[textStyle, styles.heading2, { color: themeColors.text }]}>
                  {h2Match[1]}
                </Text>
              );
            } else if (h1Match) {
              elements.push(
                <Text key={key++} selectable={isSelectable} style={[textStyle, styles.heading1, { color: themeColors.text }]}>
                  {h1Match[1]}
                </Text>
              );
            } else {
              elements.push(
                <Text key={key++} selectable={isSelectable} style={textStyle}>
                  {parseInlineMarkdown(line, textStyle, themeColors)}
                </Text>
              );
            }
          }
        }
      }
    }
    return elements;
  };

  const parseInlineMarkdown = (text: string, textStyle: TextStyle | undefined, themeColors: typeof theme): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = 0;

    const combinedRegex = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[(.+?)\]\((.+?)\))/g;
    let match;
    let lastIndex = 0;

    while ((match = combinedRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        elements.push(text.slice(lastIndex, match.index));
      }

      const fullMatch = match[0];

      if (fullMatch.startsWith("**") && fullMatch.endsWith("**")) {
        const content = fullMatch.slice(2, -2);
        elements.push(
          <Text key={key++} style={[textStyle, styles.bold]}>
            {content}
          </Text>
        );
      } else if (fullMatch.startsWith("*") && fullMatch.endsWith("*") && !fullMatch.startsWith("**")) {
        const content = fullMatch.slice(1, -1);
        elements.push(
          <Text key={key++} style={[textStyle, styles.italic]}>
            {content}
          </Text>
        );
      } else if (fullMatch.startsWith("`") && fullMatch.endsWith("`")) {
        const content = fullMatch.slice(1, -1);
        elements.push(
          <Text
            key={key++}
            style={[
              textStyle,
              styles.code,
              { backgroundColor: themeColors.backgroundTertiary, color: themeColors.primaryAccent },
            ]}
          >
            {content}
          </Text>
        );
      } else if (fullMatch.startsWith("[")) {
        const linkMatch = /\[(.+?)\]\((.+?)\)/.exec(fullMatch);
        if (linkMatch) {
          const [, linkText, url] = linkMatch;
          elements.push(
            <Text
              key={key++}
              style={[textStyle, { color: themeColors.link }]}
              onPress={() => Linking.openURL(url)}
            >
              {linkText}
            </Text>
          );
        }
      }

      lastIndex = match.index + fullMatch.length;
    }

    if (lastIndex < text.length) {
      elements.push(text.slice(lastIndex));
    }

    return elements.length > 0 ? elements : [text];
  };

  const parsedContent = useMemo(() => parseContent(answer), [answer, theme, isDark, selectable]);

  return (
    <View>
      {thinking ? (
        <Pressable
          style={styles.thinkingToggle}
          onPress={() => setShowThinking(!showThinking)}
        >
          <Feather 
            name={showThinking ? "chevron-down" : "chevron-right"} 
            size={14} 
            color={theme.textTertiary} 
          />
          <Text style={[styles.thinkingLabel, { color: theme.textTertiary }]}>
            thinking process
          </Text>
        </Pressable>
      ) : null}
      
      {thinking && showThinking ? (
        <View style={[styles.thinkingContent, { backgroundColor: theme.backgroundSecondary }]}>
          <Text selectable={selectable} style={[styles.thinkingText, { color: theme.textSecondary }]}>
            {thinking}
          </Text>
        </View>
      ) : null}
      
      {parsedContent}
    </View>
  );
}

export const MarkdownText = React.memo(MarkdownTextComponent);

const skeletonStyles = StyleSheet.create({
  iconRow: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 0,
  },
  errorBox: {
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  retryBtn: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
});

const styles = StyleSheet.create({
  bold: {
    fontWeight: "700",
  },
  italic: {
    fontStyle: "italic",
  },
  heading1: {
    fontSize: 24,
    fontWeight: "700",
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  heading2: {
    fontSize: 20,
    fontWeight: "600",
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  heading3: {
    fontSize: 17,
    fontWeight: "600",
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  code: {
    fontFamily: "monospace",
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  codeBlock: {
    borderRadius: BorderRadius.sm,
    marginVertical: Spacing.sm,
    overflow: "hidden",
  },
  codeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
  },
  codeLang: {
    fontSize: 12,
    fontFamily: "monospace",
    textTransform: "lowercase",
  },
  codeScroll: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  codeText: {
    fontFamily: "monospace",
    fontSize: 13,
    lineHeight: 20,
  },
  imageContainer: {
    marginVertical: Spacing.sm,
    alignItems: "flex-start",
  },
  thinkingToggle: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  thinkingLabel: {
    fontSize: 12,
    fontStyle: "italic",
  },
  thinkingContent: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.md,
  },
  thinkingText: {
    fontSize: 13,
    lineHeight: 20,
  },
  tableContainer: {
    marginVertical: Spacing.sm,
  },
  table: {
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
  },
  tableRow: {
    flexDirection: "row",
  },
  tableHeader: {
  },
  tableCell: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRightWidth: 1,
    minWidth: 80,
  },
  tableHeaderText: {
    fontWeight: "600",
    fontSize: 14,
  },
  tableCellText: {
    fontSize: 14,
  },
});
