import React from "react";
import { Text, StyleSheet, Linking, TextStyle } from "react-native";
import { useTheme } from "@/hooks/useTheme";

interface MarkdownTextProps {
  children: string;
  style?: TextStyle;
}

export function MarkdownText({ children, style }: MarkdownTextProps) {
  const { theme } = useTheme();

  const parseMarkdown = (text: string): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = 0;

    const patterns = [
      { regex: /\*\*(.+?)\*\*/g, type: "bold" },
      { regex: /\*(.+?)\*/g, type: "italic" },
      { regex: /`(.+?)`/g, type: "code" },
      { regex: /\[(.+?)\]\((.+?)\)/g, type: "link" },
    ];

    let remaining = text;
    let lastIndex = 0;

    const combinedRegex = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[(.+?)\]\((.+?)\))/g;
    let match;

    while ((match = combinedRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        elements.push(
          <Text key={key++} style={style}>
            {text.slice(lastIndex, match.index)}
          </Text>
        );
      }

      const fullMatch = match[0];

      if (fullMatch.startsWith("**") && fullMatch.endsWith("**")) {
        const content = fullMatch.slice(2, -2);
        elements.push(
          <Text key={key++} style={[style, styles.bold]}>
            {content}
          </Text>
        );
      } else if (fullMatch.startsWith("*") && fullMatch.endsWith("*") && !fullMatch.startsWith("**")) {
        const content = fullMatch.slice(1, -1);
        elements.push(
          <Text key={key++} style={[style, styles.italic]}>
            {content}
          </Text>
        );
      } else if (fullMatch.startsWith("`") && fullMatch.endsWith("`")) {
        const content = fullMatch.slice(1, -1);
        elements.push(
          <Text
            key={key++}
            style={[
              style,
              styles.code,
              { backgroundColor: theme.backgroundTertiary, color: theme.primaryAccent },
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
              style={[style, { color: theme.link }]}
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
      elements.push(
        <Text key={key++} style={style}>
          {text.slice(lastIndex)}
        </Text>
      );
    }

    return elements.length > 0 ? elements : [<Text key={0} style={style}>{text}</Text>];
  };

  return <Text style={style}>{parseMarkdown(children)}</Text>;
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
    paddingVertical: 1,
    borderRadius: 4,
  },
});
