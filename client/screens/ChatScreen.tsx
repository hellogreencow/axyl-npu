import React, { useEffect, useRef, useState, useMemo } from "react";
import { View, FlatList, StyleSheet, Alert, Pressable, ScrollView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useRoute, useNavigation, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { File } from "expo-file-system";

import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { MessageBubble } from "@/components/MessageBubble";
import { ChatInput, AttachedFile } from "@/components/ChatInput";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { ThemedText } from "@/components/ThemedText";
import { ContextMeter } from "@/components/ContextMeter";
import { useConversation, useSendMessage, useDeleteConversation, useSummarizeConversation, useModels } from "@/hooks/useConversations";
import { getApiUrl } from "@/lib/query-client";
import { estimateMessageTokens, DEFAULT_CONTEXT_LIMIT, SUMMARIZE_THRESHOLD } from "@/lib/tokenCounter";
import type { Message } from "@/types/chat";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type ChatRouteProp = RouteProp<RootStackParamList, "Chat">;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const IMAGE_MODELS = [
  { id: "google/gemini-2.5-flash-preview-image-generation", name: "Gemini Flash", icon: "zap" as const },
  { id: "black-forest-labs/flux-1.1-pro", name: "FLUX Pro", icon: "star" as const },
  { id: "black-forest-labs/flux-schnell", name: "FLUX Fast", icon: "fast-forward" as const },
  { id: "openai/gpt-image-1", name: "GPT Image", icon: "image" as const },
];

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const route = useRoute<ChatRouteProp>();
  const navigation = useNavigation<NavigationProp>();
  const flatListRef = useRef<FlatList>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [pendingImagePrompt, setPendingImagePrompt] = useState<string | null>(null);

  const { conversationId, initialMessage } = route.params as { conversationId: number; initialMessage?: string };
  const { data: conversation, isLoading, refetch } = useConversation(conversationId);
  const { data: models } = useModels();
  const sendMessage = useSendMessage();
  const deleteConversation = useDeleteConversation();
  const summarizeConversation = useSummarizeConversation();
  const [hasProcessedInitial, setHasProcessedInitial] = useState(false);
  const [showContextMeter, setShowContextMeter] = useState(false);

  const contextLimit = useMemo(() => {
    if (!conversation?.model || !models) return DEFAULT_CONTEXT_LIMIT;
    const model = models.find(m => m.id === conversation.model);
    return model?.contextLength || DEFAULT_CONTEXT_LIMIT;
  }, [conversation?.model, models]);

  const currentTokens = useMemo(() => {
    if (!conversation?.messages) return 0;
    return estimateMessageTokens(
      conversation.messages.map(m => ({ role: m.role, content: m.content }))
    );
  }, [conversation?.messages]);

  const contextPercentage = contextLimit > 0 ? (currentTokens / contextLimit) * 100 : 0;

  useEffect(() => {
    setShowContextMeter(contextPercentage >= 50);
  }, [contextPercentage]);

  const handleSummarize = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await summarizeConversation.mutateAsync({
        conversationId,
        model: conversation?.model || undefined,
      });
      await refetch();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert("Error", "Failed to summarize conversation.");
    }
  };

  useEffect(() => {
    if (conversation) {
      navigation.setOptions({
        headerTitle: conversation.title,
        headerRight: () => (
          <HeaderButton
            onPress={handleDelete}
            pressColor="transparent"
            pressOpacity={0.6}
          >
            <Feather name="trash-2" size={20} color={theme.destructive} />
          </HeaderButton>
        ),
      });
    }
  }, [conversation, navigation, theme]);

  useEffect(() => {
    if (initialMessage && conversation && !hasProcessedInitial) {
      setHasProcessedInitial(true);
      handleSend(initialMessage);
    }
  }, [initialMessage, conversation, hasProcessedInitial]);

  const handleDelete = () => {
    Alert.alert(
      "Delete Conversation",
      "Are you sure you want to delete this conversation?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteConversation.mutateAsync(conversationId);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const uploadFiles = async (files: AttachedFile[]): Promise<Array<{url: string; name: string; type: string; size: number}>> => {
    const formData = new FormData();
    
    for (const file of files) {
      if (Platform.OS === 'web') {
        const response = await fetch(file.uri);
        const blob = await response.blob();
        formData.append('files', blob, file.name);
      } else {
        const fileObj = new File(file.uri);
        formData.append('files', fileObj as any);
      }
    }

    const uploadUrl = new URL('/api/upload', getApiUrl()).toString();
    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('Upload failed');
    }

    const result = await response.json();
    return result.files;
  };

  const handleSend = async (content: string, attachedFiles?: AttachedFile[]) => {
    let messageContent = content;
    let uploadedAttachments: string | undefined;

    if (attachedFiles && attachedFiles.length > 0) {
      try {
        const uploaded = await uploadFiles(attachedFiles);
        uploadedAttachments = JSON.stringify(uploaded);
        const fileNames = uploaded.map(f => f.name).join(', ');
        messageContent = content ? `${content}\n\n[Attached: ${fileNames}]` : `[Attached: ${fileNames}]`;
      } catch (error) {
        Alert.alert("Upload Error", "Failed to upload files. Please try again.");
        return;
      }
    }

    setPendingMessage(messageContent);
    try {
      const response = await sendMessage.mutateAsync({
        conversationId,
        content: messageContent,
        model: conversation?.model || undefined,
        userId: user?.id,
        attachments: uploadedAttachments,
      });

      if (response.actionType === "image_offer") {
        setPendingImagePrompt(content);
        setShowImagePicker(true);
      }

      await refetch();
    } catch (error) {
      Alert.alert("Error", "Failed to send message. Please try again.");
    } finally {
      setPendingMessage(null);
    }
  };

  const handleSelectImageModel = async (modelId: string) => {
    if (!pendingImagePrompt) return;
    
    setShowImagePicker(false);
    setPendingMessage("generating image...");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const response = await fetch(`${getApiUrl()}/api/generate-image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: pendingImagePrompt,
          model: modelId,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to generate image");
      }

      const data = await response.json();
      
      if (data.imageUrl) {
        await fetch(`${getApiUrl()}/api/conversations/${conversationId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: `Here's the image I created for you.\n\n![Generated Image](${data.imageUrl})`,
            role: "assistant",
            skipAI: true,
          }),
        });
      }

      await refetch();
    } catch (error) {
      Alert.alert("Error", "Failed to generate image. Please try again.");
    } finally {
      setPendingMessage(null);
      setPendingImagePrompt(null);
    }
  };

  const messages = conversation?.messages || [];
  const allMessages: Message[] = pendingMessage
    ? [...messages, { id: -1, conversationId, role: "user" as const, content: pendingMessage, createdAt: new Date().toISOString() }]
    : messages;

  const renderMessage = ({ item }: { item: Message }) => (
    <MessageBubble message={item} />
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <LoadingState message="Loading conversation..." />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <FlatList
        ref={flatListRef}
        style={styles.messageList}
        contentContainerStyle={[
          styles.messageContent,
          { paddingTop: headerHeight + Spacing.lg },
          allMessages.length === 0 ? styles.emptyContent : null,
        ]}
        data={allMessages.length > 0 ? [...allMessages].reverse() : []}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderMessage}
        inverted={allMessages.length > 0}
        ListEmptyComponent={
          <EmptyState
            icon="zap"
            title="Start the Conversation"
            description="Ask anything - I can help with text, search the web, or create images"
          />
        }
      />

      {showImagePicker ? (
        <View style={[styles.imagePickerContainer, { backgroundColor: theme.backgroundDefault, borderTopColor: theme.border }]}>
          <ThemedText type="body" style={styles.imagePickerTitle}>
            Choose an image model:
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagePickerScroll}>
            {IMAGE_MODELS.map((model) => (
              <Pressable
                key={model.id}
                onPress={() => handleSelectImageModel(model.id)}
                style={[styles.imageModelOption, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              >
                <Feather name={model.icon} size={20} color={theme.primaryAccent} />
                <ThemedText type="small" style={styles.imageModelName}>{model.name}</ThemedText>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable 
            onPress={() => { setShowImagePicker(false); setPendingImagePrompt(null); }}
            style={styles.cancelButton}
          >
            <ThemedText type="small" style={{ color: theme.textSecondary }}>Cancel</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={{ paddingBottom: insets.bottom }}>
          {showContextMeter ? (
            <View style={styles.contextMeterWrapper}>
              <ContextMeter
                currentTokens={currentTokens}
                contextLimit={contextLimit}
                onSummarize={contextPercentage >= SUMMARIZE_THRESHOLD * 100 ? handleSummarize : undefined}
                isSummarizing={summarizeConversation.isPending}
              />
            </View>
          ) : null}
          <ChatInput
            onSend={handleSend}
            isLoading={sendMessage.isPending}
            placeholder="Ask Jarvis"
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  messageList: {
    flex: 1,
  },
  messageContent: {
    paddingBottom: Spacing.lg,
  },
  emptyContent: {
    flex: 1,
  },
  imagePickerContainer: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    borderTopWidth: 1,
  },
  imagePickerTitle: {
    marginBottom: Spacing.md,
    fontWeight: "500",
  },
  imagePickerScroll: {
    marginBottom: Spacing.md,
  },
  imageModelOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginRight: Spacing.sm,
    gap: Spacing.sm,
  },
  imageModelName: {
    fontWeight: "500",
  },
  cancelButton: {
    alignSelf: "center",
    padding: Spacing.sm,
  },
  contextMeterWrapper: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
  },
});
