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
          {item.content}
        </ThemedText>

        {item.suggestedServer ? (
          <View style={[styles.serverCard, { backgroundColor: theme.backgroundDefault }]}>
            <View style={styles.serverInfo}>
              <ThemedText style={styles.serverName}>{item.suggestedServer.name}</ThemedText>
              <ThemedText style={[styles.serverDesc, { color: theme.textSecondary }]}>
                {item.suggestedServer.description}
              </ThemedText>
              <ThemedText style={[styles.serverUrl, { color: theme.textTertiary }]}>
                {item.suggestedServer.url}
              </ThemedText>
            </View>
            <Pressable
              style={[styles.addButton, { backgroundColor: theme.primaryAccent }]}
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
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Feather name="plus" size={14} color="#FFFFFF" />
                  <ThemedText style={styles.addButtonText}>test & add</ThemedText>
                </>
              )}
            </Pressable>
          </View>
        ) : null}

        {item.testResult ? (
          <View
            style={[
              styles.testResult,
              {
                backgroundColor: item.testResult.success
                  ? theme.localIndicator + "20"
                  : theme.destructive + "20",
              },
            ]}
          >
            <Feather
              name={item.testResult.success ? "check-circle" : "x-circle"}
              size={14}
              color={item.testResult.success ? theme.localIndicator : theme.destructive}
            />
            <ThemedText
              style={[
                styles.testResultText,
                {
                  color: item.testResult.success ? theme.localIndicator : theme.destructive,
                },
              ]}
            >
              {item.testResult.message}
            </ThemedText>
          </View>
        ) : null}

        {item.testResult?.tools && item.testResult.tools.length > 0 ? (
          <View style={styles.toolsList}>
            <ThemedText style={[styles.toolsLabel, { color: theme.textTertiary }]}>
              available tools:
            </ThemedText>
            {item.testResult.tools.slice(0, 5).map((tool, i) => (
              <ThemedText key={i} style={[styles.toolName, { color: theme.primaryAccent }]}>
                {tool}
              </ThemedText>
            ))}
            {item.testResult.tools.length > 5 ? (
              <ThemedText style={[styles.toolsMore, { color: theme.textTertiary }]}>
                +{item.testResult.tools.length - 5} more
              </ThemedText>
            ) : null}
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
        <ThemedText style={styles.title}>mcp setup assistant</ThemedText>
        <Pressable onPress={onClose} hitSlop={8}>
          <Feather name="x" size={24} color={theme.text} />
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
              <ActivityIndicator size="small" color={theme.primaryAccent} />
              <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
                {loadingStep}
              </ThemedText>
            </View>
          ) : null
        }
      />

      <View style={[styles.inputContainer, { backgroundColor: theme.backgroundDefault }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="describe what you need..."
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
          <Feather name="send" size={18} color={theme.primaryAccent} />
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
    paddingBottom: Spacing.md,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  messageList: {
    paddingVertical: Spacing.sm,
    flexGrow: 1,
  },
  messageBubble: {
    marginBottom: Spacing.md,
  },
  userBubble: {
    alignItems: "flex-end",
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  serverCard: {
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  serverInfo: {
    marginBottom: Spacing.sm,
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
    fontFamily: "monospace",
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    gap: Spacing.xs,
  },
  addButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 13,
  },
  testResult: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: BorderRadius.xs,
  },
  testResultText: {
    fontSize: 12,
  },
  toolsList: {
    marginTop: Spacing.sm,
    gap: 2,
  },
  toolsLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  toolName: {
    fontSize: 12,
    fontFamily: "monospace",
  },
  toolsMore: {
    fontSize: 11,
    marginTop: 2,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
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
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  loadingText: {
    fontSize: 13,
    fontStyle: "italic",
  },
});
