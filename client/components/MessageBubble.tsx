import React, { useEffect, useState, useCallback } from "react";
import { View, StyleSheet, Pressable, Dimensions } from "react-native";
import Animated, { 
  useSharedValue, 
  useAnimatedStyle, 
  withTiming,
  withRepeat,
  Easing,
  interpolate,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, Fonts } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import type { Message, MessageAttachment } from "@/types/chat";

const screenWidthStatic = Dimensions.get("window").width;
const videoMaxWidth = Math.min(screenWidthStatic - 80, 500);
const videoHeight = videoMaxWidth * (9 / 16);

function resolveUrl(url: string): string {
  if (url.startsWith("/")) {
    return `${getApiUrl()}${url}`;
  }
  return url;
}

const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

function SkeletonLoader({ width, height, aspectRatio, borderRadius }: { width?: number | string; height?: number; aspectRatio?: number; borderRadius?: number }) {
  const { theme, isDark } = useTheme();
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
    return {
      transform: [{ translateX }],
    };
  });

  const containerStyle: any = {
    backgroundColor: baseColor,
    borderRadius: borderRadius ?? BorderRadius.sm,
    overflow: "hidden" as const,
  };
  if (width !== undefined) containerStyle.width = width;
  if (height !== undefined) containerStyle.height = height;
  if (aspectRatio !== undefined) containerStyle.aspectRatio = aspectRatio;

  return (
    <View style={containerStyle}>
      <View style={styles.skeletonIconRow}>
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

function ImageErrorFallback({ width, height }: { width?: number; height?: number }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.imageErrorContainer, { backgroundColor: theme.backgroundSecondary, width: width ?? "100%", height: height ?? 200 }]}>
      <Feather name="image" size={24} color={theme.textSecondary} />
      <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.xs }}>
        {"Failed to load"}
      </ThemedText>
    </View>
  );
}

function InlineVideoPlayer({ uri }: { uri: string }) {
  const { theme } = useTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const resolvedUri = resolveUrl(uri);

  const player = useVideoPlayer(resolvedUri, (p) => {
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
    return () => {
      subscription.remove();
    };
  }, [player]);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setHasError(false);
    player.replace({ uri: resolvedUri });
  }, [player, resolvedUri]);

  if (hasError) {
    return (
      <View style={[styles.videoErrorContainer, { width: videoMaxWidth, height: videoHeight, backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="alert-circle" size={24} color={theme.textSecondary} />
        <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.xs }}>
          {"Video failed to load"}
        </ThemedText>
        <Pressable onPress={handleRetry} style={[styles.retryButton, { backgroundColor: theme.primaryAccent }]}>
          <ThemedText type="small" style={{ color: "#FFFFFF" }}>
            {"Retry"}
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ width: videoMaxWidth, height: videoHeight }}>
      {isLoading ? (
        <SkeletonLoader width={videoMaxWidth} height={videoHeight} />
      ) : null}
      <VideoView
        player={player}
        style={[
          { width: videoMaxWidth, height: videoHeight, borderRadius: BorderRadius.sm },
          isLoading ? styles.hiddenMedia : undefined,
        ]}
        allowsFullscreen
        allowsPictureInPicture
      />
    </View>
  );
}

interface MessageBubbleProps {
  message: Message;
  isFirstResponse?: boolean;
}

export function MessageBubble({ message, isFirstResponse = false }: MessageBubbleProps) {
  const { theme, isDark } = useTheme();
  const isUser = message.role === "user";
  
  const opacity = useSharedValue(isUser ? 1 : 0);
  
  useEffect(() => {
    if (!isUser) {
      const duration = isFirstResponse ? 800 : 300;
      opacity.value = withTiming(1, { 
        duration, 
        easing: Easing.out(Easing.ease) 
      });
    }
  }, [isUser, isFirstResponse]);
  
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));
  const screenWidth = Dimensions.get("window").width;
  const maxImageWidth = Math.min(screenWidth - 80, 500);

  const handleCopy = async () => {
    await Clipboard.setStringAsync(message.content);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const parseAttachments = (): MessageAttachment[] => {
    if (!message.attachments) return [];
    try {
      return JSON.parse(message.attachments);
    } catch {
      return [];
    }
  };

  const attachments = parseAttachments();
  const isImageType = (type: string) => type.startsWith("image/");

  const renderAttachments = () => {
    if (attachments.length === 0) return null;

    return (
      <View style={styles.attachmentsContainer}>
        {attachments.map((attachment, index) => {
          const imageUrl = resolveUrl(attachment.url);

          if (isImageType(attachment.type)) {
            return (
              <MediaImage key={index} uri={imageUrl} maxWidth={maxImageWidth} />
            );
          } else {
            return (
              <View key={index} style={[styles.fileAttachment, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="file" size={16} color={theme.textSecondary} />
                <ThemedText type="small" numberOfLines={1} style={styles.fileName}>
                  {attachment.name}
                </ThemedText>
              </View>
            );
          }
        })}
      </View>
    );
  };

  const isVideoUrl = (url: string) => {
    if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return true;
    if (/generativelanguage\.googleapis\.com/i.test(url)) return true;
    if (/storage\.googleapis\.com/i.test(url)) return true;
    return false;
  };

  const renderTextWithMedia = (text: string, keyPrefix: string): React.ReactNode[] => {
    const mediaRegex = /!\[([^\]]*)\]\(([^)]+)\)|\[([Vv][Ii][Dd][Ee][Oo])\]\(([^)]+)\)/g;
    const nodes: React.ReactNode[] = [];
    let lastIdx = 0;
    let m;

    while ((m = mediaRegex.exec(text)) !== null) {
      if (m.index > lastIdx) {
        nodes.push(
          <ThemedText key={`${keyPrefix}-t-${lastIdx}`} style={styles.messageText}>
            {text.slice(lastIdx, m.index)}
          </ThemedText>
        );
      }

      if (m[1] !== undefined) {
        const url = resolveUrl(m[2]);
        nodes.push(
          <MediaImage key={`${keyPrefix}-img-${m.index}`} uri={url} maxWidth={maxImageWidth} />
        );
      } else if (m[3] !== undefined && isVideoUrl(m[4])) {
        nodes.push(
          <InlineVideoPlayer key={`${keyPrefix}-vid-${m.index}`} uri={m[4]} />
        );
      } else {
        nodes.push(
          <ThemedText key={`${keyPrefix}-t-${m.index}`} style={styles.messageText}>
            {m[0]}
          </ThemedText>
        );
      }

      lastIdx = m.index + m[0].length;
    }

    if (lastIdx < text.length) {
      nodes.push(
        <ThemedText key={`${keyPrefix}-t-${lastIdx}`} style={styles.messageText}>
          {text.slice(lastIdx)}
        </ThemedText>
      );
    }

    return nodes;
  };

  const renderContent = () => {
    const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(message.content)) !== null) {
      if (match.index > lastIndex) {
        const textBefore = message.content.slice(lastIndex, match.index);
        parts.push(...renderTextWithMedia(textBefore, `pre-${lastIndex}`));
      }

      const language = match[1] || "";
      const code = match[2];
      parts.push(
        <View key={`code-${match.index}`} style={[styles.codeBlock, { backgroundColor: isDark ? "#1E1E1E" : "#F6F8FA" }]}>
          {language ? (
            <View style={[styles.codeHeader, { borderBottomColor: isDark ? "#333" : "#E1E4E8" }]}>
              <ThemedText style={[styles.codeLanguage, { color: theme.textSecondary }]}>
                {language}
              </ThemedText>
              <Pressable onPress={() => Clipboard.setStringAsync(code.trim())} hitSlop={8}>
                <Feather name="copy" size={14} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}
          <ThemedText style={[styles.codeText, { color: isDark ? "#E6EDF3" : "#24292F", fontFamily: Fonts.mono }]}>
            {code.trim()}
          </ThemedText>
        </View>
      );

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < message.content.length) {
      parts.push(...renderTextWithMedia(message.content.slice(lastIndex), `post-${lastIndex}`));
    }

    return parts.length > 0 ? parts : (
      <ThemedText style={styles.messageText}>
        {message.content}
      </ThemedText>
    );
  };

  const content = (
    <View style={styles.innerContainer}>
      <View style={[styles.avatar, { backgroundColor: isUser ? theme.primaryAccent : theme.backgroundSecondary }]}>
        <Feather 
          name={isUser ? "user" : "cpu"} 
          size={16} 
          color={isUser ? "#FFFFFF" : theme.text} 
        />
      </View>
      <View style={styles.content}>
        <ThemedText type="small" style={[styles.roleName, { color: theme.textSecondary }]}>
          {isUser ? "You" : "Jarvis"}
        </ThemedText>
        {renderAttachments()}
        <View style={styles.messageContent}>
          {renderContent()}
        </View>
        {!isUser ? (
          <View style={styles.actions}>
            <Pressable 
              onPress={handleCopy} 
              style={[styles.actionButton, { backgroundColor: theme.backgroundSecondary }]}
              hitSlop={8} 
              testID={`copy-message-${message.id}`}
            >
              <Feather name="copy" size={14} color={theme.textSecondary} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );

  if (!isUser) {
    return (
      <Animated.View style={[styles.container, { backgroundColor: theme.assistantBubble }, animatedStyle]}>
        {content}
      </Animated.View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: "transparent" }]}>
      {content}
    </View>
  );
}

function MediaImage({ uri, maxWidth }: { uri: string; maxWidth: number }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imageWidth = maxWidth;
  const imageHeight = Math.round(imageWidth * 0.75);

  if (hasError) {
    return <ImageErrorFallback width={imageWidth} height={imageHeight} />;
  }

  return (
    <View style={[styles.mediaImageWrapper, { width: imageWidth, height: imageHeight }]}>
      {!isLoaded ? (
        <View style={StyleSheet.absoluteFill}>
          <SkeletonLoader width={imageWidth} height={imageHeight} />
        </View>
      ) : null}
      <Image
        source={{ uri }}
        style={{ width: imageWidth, height: imageHeight, borderRadius: BorderRadius.sm }}
        contentFit="cover"
        transition={300}
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  innerContainer: {
    flexDirection: "row",
    maxWidth: 800,
    alignSelf: "center",
    width: "100%",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
    flexShrink: 0,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  roleName: {
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  messageContent: {
    gap: Spacing.sm,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 26,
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
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  codeLanguage: {
    fontSize: 12,
    fontWeight: "500",
  },
  codeText: {
    fontSize: 14,
    lineHeight: 22,
    padding: Spacing.md,
  },
  actions: {
    flexDirection: "row",
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  actionButton: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.xs,
  },
  attachmentsContainer: {
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  inlineImage: {
    borderRadius: BorderRadius.sm,
  },
  mediaImageWrapper: {
    width: "100%",
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
  },
  fileAttachment: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    gap: Spacing.xs,
  },
  fileName: {
    flex: 1,
  },
  imageErrorContainer: {
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  videoErrorContainer: {
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  skeletonIconRow: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 0,
  },
  hiddenMedia: {
    opacity: 0,
    position: "absolute",
  },
  retryButton: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
});
