import React, { useState, useRef, useEffect } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  FlatList,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { ThemedText } from "./ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";
import { addMCPServer, connectToServer, MCPServer } from "@/lib/mcpClient";

interface MCPSetupMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestedServer?: {
    name: string;
    url: string;
    description: string;
  };
  testResult?: {
    success: boolean;
    message: string;
    tools?: string[];
  };
}

interface MCPSetupAssistantProps {
  onServerAdded: (server: MCPServer) => void;
  onClose: () => void;
}

export function MCPSetupAssistant({ onServerAdded, onClose }: MCPSetupAssistantProps) {
  const { theme } = useTheme();
  const [messages, setMessages] = useState<MCPSetupMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "hi! i can help you set up mcp servers. tell me what tools you need - like file access, github, web search, or database - and i'll find the right server for you.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<string | null>(null);
  const [testingServer, setTestingServer] = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: MCPSetupMessage = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      setLoadingStep("searching for mcp servers...");
      
      const response = await apiRequest("POST", "/api/mcp-setup-assist", {
        query: userMessage.content,
        history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });

      const data = await response.json();

      setLoadingStep(null);

      const assistantMessage: MCPSetupMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.message,
        suggestedServer: data.suggestedServer,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      setLoadingStep(null);
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: "sorry, i had trouble searching for that. can you try describing what you need differently?",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const testAndAddServer = async (name: string, url: string, description: string) => {
    setTestingServer(url);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      setLoadingStep("testing connection...");
      
      const response = await apiRequest("POST", "/api/mcp-test-connection", { url });
      const testData = await response.json();

      if (testData.success) {
        setLoadingStep("adding server...");
        const server = await addMCPServer(name, url, description);
        
        try {
          await connectToServer(server.id);
          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              role: "assistant",
              content: `connected to ${name}!`,
              testResult: {
                success: true,
                message: `server is working with ${testData.tools?.length || 0} tools available`,
                tools: testData.tools,
              },
            },
          ]);
          onServerAdded(server);
        } catch (connectError) {
          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              role: "assistant",
              content: `added ${name} but couldn't connect right now. you can try connecting later from settings.`,
              testResult: {
                success: false,
                message: String(connectError),
              },
            },
          ]);
          onServerAdded(server);
        }
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: "assistant",
            content: `couldn't connect to the server. ${testData.error || "make sure it's running and the url is correct."}`,
            testResult: {
              success: false,
              message: testData.error || "connection failed",
            },
          },
        ]);
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content: "connection test failed. the server might not be running or the url might be incorrect.",
          testResult: {
            success: false,
            message: String(error),
          },
        },
      ]);
    } finally {
      setTestingServer(null);
      setLoadingStep(null);
    }
  };

  const renderMessage = ({ item }: { item: MCPSetupMessage }) => {
    const isUser = item.role === "user";

    return (
      <View style={[styles.messageBubble, isUser && styles.userBubble]}>
        <ThemedText
          style={[
            styles.messageText,
            { color: isUser ? theme.textSecondary : theme.text },
          ]}
        >
          {isUser ? `> ${item.content}` : item.content}
        </ThemedText>

        {item.suggestedServer ? (
          <View style={styles.serverCard}>
            <View style={[styles.serverDivider, { backgroundColor: theme.primaryAccent }]} />
            <View style={styles.serverInfo}>
              <ThemedText style={[styles.serverName, { color: theme.primaryAccent }]}>
                {item.suggestedServer.name}
              </ThemedText>
              <ThemedText style={[styles.serverDesc, { color: theme.textSecondary }]}>
                {item.suggestedServer.description}
              </ThemedText>
              <ThemedText style={[styles.serverUrl, { color: theme.textTertiary }]}>
                {item.suggestedServer.url}
              </ThemedText>
            </View>
            <Pressable
              style={styles.addButton}
              onPress={() =>
                testAndAddServer(
                  item.suggestedServer!.name,
                  item.suggestedServer!.url,
                  item.suggestedServer!.description
                )
              }
              disabled={testingServer === item.suggestedServer.url}
            >
              {testingServer === item.suggestedServer.url ? (
                <ActivityIndicator size="small" color={theme.primaryAccent} />
              ) : (
                <ThemedText style={[styles.addButtonText, { color: theme.primaryAccent }]}>
                  [test & add]
                </ThemedText>
              )}
            </Pressable>
          </View>
        ) : null}

        {item.testResult ? (
          <View style={styles.testResult}>
            <ThemedText
              style={[
                styles.testResultText,
                {
                  color: item.testResult.success ? theme.localIndicator : theme.destructive,
                },
              ]}
            >
              {item.testResult.success ? "+" : "x"} {item.testResult.message}
            </ThemedText>
          </View>
        ) : null}

        {item.testResult?.tools && item.testResult.tools.length > 0 ? (
          <View style={styles.toolsList}>
            <ThemedText style={[styles.toolsLabel, { color: theme.textTertiary }]}>
              tools:
            </ThemedText>
            <ThemedText style={[styles.toolName, { color: theme.textSecondary }]}>
              {item.testResult.tools.slice(0, 5).join(", ")}
              {item.testResult.tools.length > 5 ? ` +${item.testResult.tools.length - 5} more` : ""}
            </ThemedText>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={100}
    >
      <View style={styles.header}>
        <ThemedText style={[styles.title, { color: theme.textSecondary }]}>
          // mcp setup
        </ThemedText>
        <Pressable onPress={onClose} hitSlop={8}>
          <ThemedText style={{ color: theme.textTertiary }}>[x]</ThemedText>
        </Pressable>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
        ListFooterComponent={
          isLoading && loadingStep ? (
            <View style={styles.loadingContainer}>
              <ThemedText style={[styles.loadingText, { color: theme.textTertiary }]}>
                ... {loadingStep}
              </ThemedText>
            </View>
          ) : null
        }
      />

      <View style={[styles.inputContainer, { borderTopColor: theme.divider }]}>
        <ThemedText style={{ color: theme.textTertiary }}>{">"}</ThemedText>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="describe what you need"
          placeholderTextColor={theme.textTertiary}
          style={[styles.input, { color: theme.text }]}
          onSubmitEditing={sendMessage}
          editable={!isLoading}
        />
        <Pressable
          onPress={sendMessage}
          disabled={isLoading || !input.trim()}
          style={[
            styles.sendButton,
            { opacity: isLoading || !input.trim() ? 0.5 : 1 },
          ]}
        >
          <ThemedText style={{ color: theme.primaryAccent }}>[send]</ThemedText>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: 13,
  },
  messageList: {
    paddingVertical: Spacing.sm,
    flexGrow: 1,
  },
  messageBubble: {
    marginBottom: Spacing.md,
  },
  userBubble: {},
  messageText: {
    fontSize: 14,
    lineHeight: 22,
  },
  serverCard: {
    marginTop: Spacing.sm,
    paddingLeft: Spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  serverDivider: {
    width: 2,
    alignSelf: "stretch",
    marginRight: Spacing.md,
  },
  serverInfo: {
    flex: 1,
  },
  serverName: {
    fontWeight: "600",
    fontSize: 14,
  },
  serverDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  serverUrl: {
    fontSize: 11,
    marginTop: 4,
  },
  addButton: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  addButtonText: {
    fontWeight: "600",
    fontSize: 12,
  },
  testResult: {
    marginTop: Spacing.xs,
    paddingLeft: Spacing.md,
  },
  testResultText: {
    fontSize: 12,
  },
  toolsList: {
    marginTop: Spacing.xs,
    paddingLeft: Spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  toolsLabel: {
    fontSize: 11,
  },
  toolName: {
    fontSize: 11,
  },
  toolsMore: {
    fontSize: 11,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: Spacing.xs,
  },
  sendButton: {
    padding: Spacing.xs,
  },
  loadingContainer: {
    paddingVertical: Spacing.sm,
  },
  loadingText: {
    fontSize: 13,
  },
});
