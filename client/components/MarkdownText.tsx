import React, { useState, useMemo, useCallback } from "react";
import { Text, View, StyleSheet, Linking, TextStyle, Pressable, ScrollView } from "react-native";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface MarkdownTextProps {
  children: string;
  style?: TextStyle;
  onImagePress?: (imageUrl: string) => void;
  selectable?: boolean;
}

const IMAGE_SIZE = 280;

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
    const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
    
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
          elements.push(...parseTextSegment(segment, key, style, theme, imageRegex, onImagePress, selectable));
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
        elements.push(...parseTextSegment(segment, key, style, theme, imageRegex, onImagePress, selectable));
      }
    }

    return elements.length > 0 ? elements : [<Text key={0} selectable={selectable} style={style}>{text}</Text>];
  };
  
  const parseTextSegment = (segment: string, startKey: number, textStyle: TextStyle | undefined, themeColors: typeof theme, imageRegex: RegExp, imageHandler?: (url: string) => void, isSelectable?: boolean): React.ReactNode[] => {
    const elements: React.ReactNode[] = [];
    let key = startKey;
    
    const imageParts = segment.split(imageRegex);
    let i = 0;
    while (i < imageParts.length) {
      if (i % 3 === 0) {
        const textPart = imageParts[i];
        if (textPart && textPart.trim()) {
          const lines = textPart.split('\n');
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
      } else if (i % 3 === 2) {
        const imageUrl = imageParts[i];
        if (imageUrl) {
          elements.push(
            <Pressable 
              key={key++} 
              onPress={() => imageHandler?.(imageUrl)}
              style={styles.imageContainer}
            >
              <Image
                source={{ uri: imageUrl }}
                style={[styles.image, { backgroundColor: themeColors.backgroundSecondary }]}
                contentFit="contain"
              />
            </Pressable>
          );
        }
      }
      i++;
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
  image: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE,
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
