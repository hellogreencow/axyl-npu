import React, { useEffect, useCallback } from "react";
import { View, StyleSheet, Dimensions, Pressable, FlatList } from "react-native";
import { BlurView } from "expo-blur";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  runOnJS,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { Conversation } from "@/types/chat";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = SCREEN_WIDTH * 0.8;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface ConversationItemProps {
  item: Conversation;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
  theme: any;
  formatDate: (date: string) => string;
}

const ConversationItem = React.memo(
  ({ item, onSelect, onDelete, theme, formatDate }: ConversationItemProps) => (
    <Pressable
      style={styles.conversationItem}
      onPress={() => onSelect(item.id)}
      onLongPress={() => onDelete(item.id)}
    >
      <ThemedText style={[styles.conversationTitle, { color: theme.text }]} numberOfLines={1}>
        {item.title || "new chat"}
      </ThemedText>
      <ThemedText style={[styles.conversationDate, { color: theme.textTertiary }]}>
        {formatDate(item.updatedAt)}
      </ThemedText>
    </Pressable>
  ),
  (prev, next) =>
    prev.item.id === next.item.id &&
    prev.item.title === next.item.title &&
    prev.item.updatedAt === next.item.updatedAt
);

interface SwipeableDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: Conversation[];
  onSelectConversation: (id: number) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: number) => void;
  credits?: number;
  subscriptionTier?: string;
}

export function SwipeableDrawer({
  isOpen,
  onClose,
  conversations,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  credits,
  subscriptionTier,
}: SwipeableDrawerProps) {
  const { theme, isDark } = useTheme();
  const { logout } = useAuth();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp>();
  const translateX = useSharedValue(-DRAWER_WIDTH);

  useEffect(() => {
    translateX.value = withTiming(isOpen ? 0 : -DRAWER_WIDTH, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [isOpen, translateX]);

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (isOpen) {
        const newX = Math.min(0, event.translationX);
        translateX.value = newX;
      }
    })
    .onEnd((event) => {
      if (event.translationX < -50 || event.velocityX < -500) {
        translateX.value = withTiming(-DRAWER_WIDTH, { duration: 250, easing: Easing.out(Easing.cubic) });
        runOnJS(onClose)();
      } else {
        translateX.value = withTiming(0, { duration: 250, easing: Easing.out(Easing.cubic) });
      }
    });

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: (translateX.value + DRAWER_WIDTH) / DRAWER_WIDTH * 0.5,
    pointerEvents: isOpen ? "auto" : "none",
  }));

  const handleSelectConversation = useCallback((id: number) => {
    onSelectConversation(id);
    onClose();
  }, [onSelectConversation, onClose]);

  const handleNewChat = () => {
    onNewChat();
    onClose();
  };

  const handleSettings = () => {
    onClose();
    navigation.navigate("Settings");
  };

  const handleVideoGeneration = () => {
    onClose();
    navigation.navigate("VideoGeneration");
  };

  const handleLogout = () => {
    onClose();
    logout();
  };

  const formatDate = useCallback((date: string) => {
    const d = new Date(date);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "today";
    if (diffDays === 1) return "yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  }, []);

  const renderItem = useCallback(({ item }: { item: Conversation }) => (
    <ConversationItem
      item={item}
      onSelect={handleSelectConversation}
      onDelete={onDeleteConversation}
      theme={theme}
      formatDate={formatDate}
    />
  ), [handleSelectConversation, onDeleteConversation, theme, formatDate]);

  return (
    <>
      <Animated.View style={[styles.overlay, overlayStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.drawer, drawerStyle, { backgroundColor: theme.backgroundRoot }]}>
          <BlurView intensity={isDark ? 40 : 20} style={styles.blurBackground} tint={isDark ? "dark" : "light"} />

          {/* Credits display at top */}
          <View style={[styles.creditsContainer, { marginTop: insets.top + Spacing.lg }]}>
            <ThemedText style={[styles.creditsLabel, { color: theme.textSecondary }]}>credits</ThemedText>
            <ThemedText style={[styles.creditsValue, { color: theme.text }]}>
              {subscriptionTier === "unlimited" ? "unlimited" : credits !== undefined ? credits.toLocaleString() : "—"}
            </ThemedText>
          </View>

          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={[styles.list, { paddingTop: Spacing.md }]}
            showsVerticalScrollIndicator={false}
            removeClippedSubviews={true}
            maxToRenderPerBatch={10}
            windowSize={5}
            initialNumToRender={15}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <ThemedText style={{ color: theme.textSecondary }}>
                  no chats yet
                </ThemedText>
              </View>
            }
            renderItem={renderItem}
          />

          <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.md }]}>
            <Pressable
              style={[styles.footerButton, { backgroundColor: theme.backgroundSecondary }]}
              onPress={handleNewChat}
            >
              <Feather name="plus" size={20} color={theme.text} />
              <ThemedText style={[styles.footerButtonText, { color: theme.text }]}>new chat</ThemedText>
            </Pressable>
            
            <Pressable
              style={[styles.footerButton, { backgroundColor: theme.backgroundSecondary }]}
              onPress={handleVideoGeneration}
              testID="button-video-generation"
            >
              <Feather name="film" size={18} color="#8B5CF6" />
              <ThemedText style={[styles.footerButtonText, { color: theme.text }]}>video generation</ThemedText>
            </Pressable>

            <Pressable
              style={[styles.footerButton, { backgroundColor: theme.backgroundSecondary }]}
              onPress={handleSettings}
              testID="button-settings"
            >
              <Feather name="settings" size={18} color={theme.textSecondary} />
              <ThemedText style={[styles.footerButtonText, { color: theme.textSecondary }]}>settings</ThemedText>
            </Pressable>

            <Pressable
              style={[styles.footerButton, { backgroundColor: theme.backgroundSecondary }]}
              onPress={handleLogout}
              testID="button-logout"
            >
              <Feather name="log-out" size={18} color={theme.textSecondary} />
              <ThemedText style={[styles.footerButtonText, { color: theme.textSecondary }]}>logout</ThemedText>
            </Pressable>
          </View>
        </Animated.View>
      </GestureDetector>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
    zIndex: 100,
  },
  drawer: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    zIndex: 101,
    overflow: "hidden",
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
  },
  blurBackground: {
    ...StyleSheet.absoluteFillObject,
  },
  list: {
    paddingHorizontal: Spacing.lg,
    flexGrow: 1,
  },
  emptyState: {
    paddingTop: Spacing.xl,
    alignItems: "center",
  },
  conversationItem: {
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.1)",
  },
  conversationTitle: {
    fontSize: 16,
  },
  conversationDate: {
    fontSize: 12,
    marginTop: 2,
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  footerButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  footerButtonText: {
    fontSize: 16,
  },
  creditsContainer: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.15)",
    overflow: "visible",
  },
  creditsLabel: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
    lineHeight: 16,
  },
  creditsValue: {
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 36,
  },
});
