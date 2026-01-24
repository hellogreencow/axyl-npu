import React from "react";
import { Text, View, StyleSheet, Linking, TextStyle, Dimensions } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface MarkdownTextProps {
  children: string;
  style?: TextStyle;
}

const { width: screenWidth } = Dimensions.get("window");
const imageWidth = screenWidth - Spacing.lg * 4;

export function MarkdownText({ children, style }: MarkdownTextProps) {
  const { theme } = useTheme();

  const parseContent = (text: string): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = 0;

    // Split by image markdown pattern
    const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
    const parts = text.split(imageRegex);
    
    // parts will be: [text, alt, url, text, alt, url, ...]
    let i = 0;
    while (i < parts.length) {
      if (i % 3 === 0) {
        // Regular text
        const textPart = parts[i];
        if (textPart && textPart.trim()) {
          elements.push(
            <Text key={key++} style={style}>
              {parseInlineMarkdown(textPart, style, theme)}
            </Text>
          );
        }
      } else if (i % 3 === 1) {
        // Alt text (skip, we use next part which is URL)
      } else if (i % 3 === 2) {
        // Image URL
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

  return <View>{parseContent(children)}</View>;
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
});
