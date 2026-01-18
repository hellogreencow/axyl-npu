import React, { useEffect, useRef, useState } from "react";
import { View, FlatList, StyleSheet, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useRoute, useNavigation, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";

import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { MessageBubble } from "@/components/MessageBubble";
import { ChatInput } from "@/components/ChatInput";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { useConversation, useSendMessage, useDeleteConversation } from "@/hooks/useConversations";
import type { Message } from "@/types/chat";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type ChatRouteProp = RouteProp<RootStackParamList, "Chat">;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const route = useRoute<ChatRouteProp>();
  const navigation = useNavigation<NavigationProp>();
  const flatListRef = useRef<FlatList>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  const { conversationId } = route.params;
  const { data: conversation, isLoading, refetch } = useConversation(conversationId);
  const sendMessage = useSendMessage();
  const deleteConversation = useDeleteConversation();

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

  const handleSend = async (content: string) => {
    setPendingMessage(content);
    try {
      await sendMessage.mutateAsync({
        conversationId,
        content,
        model: conversation?.model || undefined,
      });
      await refetch();
    } catch (error) {
      Alert.alert("Error", "Failed to send message. Please try again.");
    } finally {
      setPendingMessage(null);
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

  const isLocalModel = conversation?.model?.includes("local");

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
            icon={isLocalModel ? "cpu" : "cloud"}
            title="Start the Conversation"
            description={isLocalModel 
              ? "Using local on-device AI for complete privacy" 
              : "Connected to cloud AI models via OpenRouter"
            }
          />
        }
      />
      <View style={{ paddingBottom: insets.bottom }}>
        <ChatInput
          onSend={handleSend}
          isLoading={sendMessage.isPending}
          placeholder="Ask me anything..."
        />
      </View>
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
});
