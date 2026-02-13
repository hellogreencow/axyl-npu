import React from "react";
import { FlatList, View, StyleSheet, RefreshControl, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { ConversationCard } from "@/components/ConversationCard";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { useConversations, useDeleteConversation } from "@/hooks/useConversations";
import type { Conversation } from "@/types/chat";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const { data: conversations, isLoading, refetch, isRefetching } = useConversations();
  const deleteConversation = useDeleteConversation();

  const handleOpenConversation = (conversation: Conversation) => {
    navigation.navigate("Main", { conversationId: conversation.id });
  };

  const handleDeleteConversation = (conversation: Conversation) => {
    Alert.alert(
      "Delete Conversation",
      `Are you sure you want to delete "${conversation.title}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteConversation.mutate(conversation.id),
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: Conversation }) => (
    <ConversationCard
      conversation={item}
      onPress={() => handleOpenConversation(item)}
      onDelete={() => handleDeleteConversation(item)}
    />
  );

  const pinnedConversations = conversations?.filter((c) => c.isPinned) || [];
  const regularConversations = conversations?.filter((c) => !c.isPinned) || [];
  const sortedConversations = [...pinnedConversations, ...regularConversations];

  if (isLoading && !(conversations as Conversation[] | undefined)?.length) {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <LoadingState message="Loading conversations..." />
      </View>
    );
  }

  return (
    <FlatList
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.xl,
        },
        sortedConversations.length === 0 ? styles.emptyContent : null,
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      data={sortedConversations}
      keyExtractor={(item) => item.id.toString()}
      renderItem={renderItem}
      ListEmptyComponent={
        <EmptyState
          icon="message-circle"
          title="No Conversations Yet"
          description="Start a new chat to begin your AI-powered conversations"
        />
      }
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor={theme.link}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  emptyContent: {
    flex: 1,
  },
});
