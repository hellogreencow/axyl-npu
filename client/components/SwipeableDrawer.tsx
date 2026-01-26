import React, { useEffect } from "react";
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

const TIMING_CONFIG = {
  duration: 280,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface SwipeableDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: Conversation[];
  onSelectConversation: (id: number) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: number) => void;
}

export function SwipeableDrawer({
  isOpen,
  onClose,
  conversations,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
}: SwipeableDrawerProps) {
  const { theme, isDark } = useTheme();
  const { credits } = useAuth();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp>();
  const translateX = useSharedValue(-DRAWER_WIDTH);

  useEffect(() => {
    translateX.value = withTiming(isOpen ? 0 : -DRAWER_WIDTH, TIMING_CONFIG);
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
        translateX.value = withTiming(-DRAWER_WIDTH, TIMING_CONFIG);
        runOnJS(onClose)();
      } else {
        translateX.value = withTiming(0, TIMING_CONFIG);
      }
    });

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: (translateX.value + DRAWER_WIDTH) / DRAWER_WIDTH * 0.5,
    pointerEvents: isOpen ? "auto" : "none",
  }));

  const handleSelectConversation = (id: number) => {
    onSelectConversation(id);
    onClose();
  };

  const handleNewChat = () => {
    onNewChat();
    onClose();
  };

  const handleSettings = () => {
    onClose();
    navigation.navigate("Settings");
  };

  const formatDate = (date: string) => {
    const d = new Date(date);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "today";
    if (diffDays === 1) return "yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
  };

  const currentCredits = credits ? parseFloat(credits.credits) : 0;

  return (
    <>
      <Animated.View style={[styles.overlay, overlayStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.drawer, drawerStyle, { backgroundColor: theme.backgroundRoot }]}>
          <BlurView intensity={isDark ? 40 : 20} style={styles.blurBackground} tint={isDark ? "dark" : "light"} />
          
          <View style={[styles.header, { paddingTop: insets.top + Spacing.md }]}>
            <ThemedText style={[styles.headerTitle, { color: theme.text }]}>chats</ThemedText>
            <View style={styles.creditsRow}>
              <Feather name="zap" size={14} color={theme.primaryAccent} />
              <ThemedText style={[styles.creditsText, { color: theme.textSecondary }]}>
                {currentCredits.toFixed(0)} credits
              </ThemedText>
            </View>
          </View>

          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <ThemedText style={{ color: theme.textSecondary }}>
                  no chats yet
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                style={styles.conversationItem}
                onPress={() => handleSelectConversation(item.id)}
                onLongPress={() => onDeleteConversation(item.id)}
              >
                <ThemedText style={[styles.conversationTitle, { color: theme.text }]} numberOfLines={1}>
                  {item.title || "new chat"}
                </ThemedText>
                <ThemedText style={[styles.conversationDate, { color: theme.textTertiary }]}>
                  {formatDate(item.updatedAt)}
                </ThemedText>
              </Pressable>
            )}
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
              onPress={handleSettings}
              testID="button-settings"
            >
              <Feather name="settings" size={18} color={theme.textSecondary} />
              <ThemedText style={[styles.footerButtonText, { color: theme.textSecondary }]}>settings</ThemedText>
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
  header: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.2)",
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "600",
  },
  creditsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: Spacing.xs,
  },
  creditsText: {
    fontSize: 14,
  },
  list: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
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
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(128,128,128,0.2)",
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
});
