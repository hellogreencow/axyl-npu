import React from "react";
import {
  View,
  StyleSheet,
  FlatList,
  Pressable,
  Alert,
} from "react-native";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { apiRequest } from "@/lib/query-client";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Conversation } from "@shared/schema";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function ChatHistoryScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { theme, isDark, settings } = useTheme();
  const queryClient = useQueryClient();

  const { data: conversations = [] } = useQuery<Conversation[]>({
    queryKey: ["/api/conversations"],
  });

  const deleteConversation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/conversations/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });

  const handleSelectConversation = (id: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("Main", { conversationId: id } as any);
  };

  const handleDeleteConversation = (id: number) => {
    Alert.alert("Delete Chat", "Are you sure you want to delete this chat?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          deleteConversation.mutate(id);
        },
      },
    ]);
  };

  const handleNewChat = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("Main", { newChat: true } as any);
  };

  const hasCustomBackground = !!settings.backgroundImage;
  const backgroundColor = settings.customBackground || theme.backgroundRoot;

  const renderConversationItem = ({ item }: { item: Conversation }) => (
    <Pressable
      style={styles.conversationItem}
      onPress={() => handleSelectConversation(item.id)}
      onLongPress={() => handleDeleteConversation(item.id)}
    >
      <ThemedText style={styles.conversationTitle} numberOfLines={1}>
        {(item.title || "new chat").toLowerCase()}
      </ThemedText>
      <ThemedText style={[styles.conversationDate, { color: theme.textTertiary }]}>
        {new Date(item.updatedAt).toLocaleDateString()}
      </ThemedText>
    </Pressable>
  );

  return (
    <View style={[styles.container, { backgroundColor: hasCustomBackground ? "transparent" : backgroundColor }]}>
      {hasCustomBackground ? (
        <BlurView
          intensity={settings.backgroundBlur ?? 20}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <BlurView
        intensity={60}
        tint={isDark ? "dark" : "light"}
        style={[styles.topBlur, { height: insets.top + 50 }]}
      />

      <FlatList
        data={conversations}
        renderItem={renderConversationItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={[
          styles.list,
          { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 80 }
        ]}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <ThemedText style={{ color: theme.textSecondary }}>
              no chats yet
            </ThemedText>
          </View>
        }
      />

      <View style={[styles.bottomControls, { paddingBottom: insets.bottom + Spacing.md }]}>
        <Pressable
          style={[styles.controlButton, { backgroundColor: theme.backgroundSecondary }]}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={22} color={theme.text} />
        </Pressable>
        <Pressable
          style={[styles.controlButton, { backgroundColor: theme.backgroundSecondary }]}
          onPress={handleNewChat}
        >
          <Feather name="plus" size={22} color={theme.text} />
        </Pressable>
        <Pressable
          style={[styles.controlButton, { backgroundColor: theme.backgroundSecondary }]}
          onPress={() => navigation.navigate("Settings")}
        >
          <Feather name="settings" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBlur: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  list: {
    paddingHorizontal: Spacing.lg,
  },
  conversationItem: {
    paddingVertical: Spacing.md,
  },
  conversationTitle: {
    fontSize: 16,
  },
  conversationDate: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    paddingTop: Spacing.xl,
  },
  bottomControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.md,
    paddingTop: Spacing.md,
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
