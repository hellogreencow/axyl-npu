import React, { useState } from "react";
import { Text, View, StyleSheet, Linking, TextStyle, Dimensions, Pressable } from "react-native";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface MarkdownTextProps {
  children: string;
  style?: TextStyle;
}

const { width: screenWidth } = Dimensions.get("window");
const imageWidth = screenWidth - Spacing.lg * 4;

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

export function MarkdownText({ children, style }: MarkdownTextProps) {
  const { theme } = useTheme();
  const [showThinking, setShowThinking] = useState(false);
  
  const { thinking, answer } = extractThinkingAndAnswer(children);

  const parseContent = (text: string): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = 0;

    const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
    const parts = text.split(imageRegex);
    
    let i = 0;
    while (i < parts.length) {
      if (i % 3 === 0) {
        const textPart = parts[i];
        if (textPart && textPart.trim()) {
          elements.push(
            <Text key={key++} style={style}>
              {parseInlineMarkdown(textPart, style, theme)}
            </Text>
          );
        }
      } else if (i % 3 === 1) {
      } else if (i % 3 === 2) {
        const imageUrl = parts[i];
        if (imageUrl) {
          elements.push(
            <View key={key++} style={styles.imageContainer}>
              <Image
                source={{ uri: imageUrl }}
                style={[styles.image, { backgroundColor: theme.backgroundSecondary }]}
                contentFit="contain"
              />
            </View>
          );
        }
      }
      i++;
    }

    return elements.length > 0 ? elements : [<Text key={0} style={style}>{text}</Text>];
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
          <Text style={[styles.thinkingText, { color: theme.textSecondary }]}>
            {thinking}
          </Text>
        </View>
      ) : null}
      
      {parseContent(answer)}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: {
    fontWeight: "700",
  },
  italic: {
    fontStyle: "italic",
  },
  code: {
    fontFamily: "monospace",
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  imageContainer: {
    marginVertical: Spacing.md,
    alignItems: "center",
  },
  image: {
    width: imageWidth,
    height: imageWidth,
    borderRadius: BorderRadius.md,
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
});
