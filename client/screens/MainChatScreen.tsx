import React, { useState, useRef, useCallback, useMemo } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  FlatList,
  Animated,
  Dimensions,
  Alert,
  PanResponder,
  Platform,
  Share,
  ActionSheetIOS,
  Image,
  Keyboard,
} from "react-native";
import { BlurView } from "expo-blur";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { KeyboardAvoidingView, useKeyboardHandler } from "react-native-keyboard-controller";
import Reanimated, { useSharedValue, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import { runOnJS } from "react-native-reanimated";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { MarkdownText } from "@/components/MarkdownText";
import { ModelPicker } from "@/components/ModelPicker";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import {
  useConversations,
  useConversation,
  useCreateConversation,
  useSendMessage,
  useDeleteConversation,
} from "@/hooks/useConversations";
import type { Message, Conversation } from "@/types/chat";

const getDrawerWidth = () => Dimensions.get("window").width * 0.8;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function MainChatScreen() {
  const { theme, settings, isDark } = useTheme();
  const isMinimal = settings.preset === "oled";
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp>();

  const [currentConversationId, setCurrentConversationId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingAction, setLoadingAction] = useState<"thinking" | "searching" | "generating" | null>(null);
  const [attachedFile, setAttachedFile] = useState<{ name: string; uri: string } | null>(null);
  const [selectedModel, setSelectedModel] = useState("meta-llama/llama-3.3-70b-instruct");
  const [pendingMessage, setPendingMessage] = useState("");
  const [useChainOfThought, setUseChainOfThought] = useState(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  const drawerAnim = useRef(new Animated.Value(-getDrawerWidth())).current;
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: conversations = [], refetch: refetchConversations } = useConversations();
  const { data: currentConversation, refetch: refetchConversation } = useConversation(currentConversationId);
  const createConversation = useCreateConversation();
  const sendMessage = useSendMessage();
  const deleteConversation = useDeleteConversation();

  const flatListRef = useRef<FlatList>(null);
  
  const keyboardHeight = useSharedValue(0);
  useKeyboardHandler({
    onMove: (e) => {
      'worklet';
      keyboardHeight.value = e.height;
    },
    onEnd: (e) => {
      'worklet';
      keyboardHeight.value = e.height;
    },
  });
  
  const inputAnimatedStyle = useAnimatedStyle(() => {
    return {
      paddingBottom: keyboardHeight.value > 0 ? Spacing.md : insets.bottom + Spacing.lg,
    };
  });

  const openDrawer = useCallback(() => {
    Keyboard.dismiss();
    setDrawerOpen(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.spring(drawerAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();
  }, [drawerAnim]);

  const closeDrawer = useCallback(() => {
    Animated.spring(drawerAnim, {
      toValue: -getDrawerWidth(),
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start(() => setDrawerOpen(false));
  }, [drawerAnim]);

  const edgeSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX(20)
        .failOffsetY([-20, 20])
        .onStart((event) => {
          if (event.x < 30 && !drawerOpen) {
            runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Light);
          }
        })
        .onEnd((event) => {
          if (event.x < 50 && event.translationX > 50 && !drawerOpen) {
            runOnJS(openDrawer)();
          }
        }),
    [drawerOpen, openDrawer]
  );

  const handleNewChat = useCallback(() => {
    setCurrentConversationId(null);
    setMessage("");
    closeDrawer();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [closeDrawer]);

  const handleSelectConversation = useCallback((id: number) => {
    setCurrentConversationId(id);
    closeDrawer();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [closeDrawer]);

  const handleDeleteConversation = useCallback(async (id: number) => {
    Alert.alert("Delete Chat", "Are you sure you want to delete this chat?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteConversation.mutateAsync(id);
          if (currentConversationId === id) {
            setCurrentConversationId(null);
          }
          refetchConversations();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        },
      },
    ]);
  }, [currentConversationId, deleteConversation, refetchConversations]);

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        setAttachedFile({
          name: result.assets[0].name,
          uri: result.assets[0].uri,
        });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (error) {
      console.error("File picker error:", error);
    }
  };

  const handleSend = async (skipChainOfThought = false) => {
    if (!message.trim() || isLoading) return;

    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const userMessage = message.trim();
    setPendingMessage(userMessage);
    const lowerMessage = userMessage.toLowerCase();
    
    const isImageRequest = /\b(generate|create|make|draw|design|imagine|picture of|image of|photo of|illustration of)\b.*\b(image|picture|photo|illustration|art|artwork|logo|icon|banner|poster)\b/i.test(userMessage);
    const needsWebSearch = /\b(search|look up|find|latest|current|today|news|what is|who is|how to|when did|where is|weather|price|stock)\b/i.test(lowerMessage);

    if (isImageRequest) {
      setLoadingAction("generating");
    } else if (needsWebSearch) {
      setLoadingAction("searching");
    } else {
      setLoadingAction("thinking");
    }

    try {
      const messageContent = attachedFile
        ? `[Attached: ${attachedFile.name}]\n\n${userMessage}`
        : userMessage;

      let convId = currentConversationId;

      if (!convId) {
        const newConv = await createConversation.mutateAsync({
          title: userMessage.slice(0, 50) + (userMessage.length > 50 ? "..." : ""),
          model: selectedModel,
        });
        convId = newConv.id;
        setCurrentConversationId(convId);
      }

      setMessage("");
      setAttachedFile(null);

      await sendMessage.mutateAsync({
        conversationId: convId!,
        content: messageContent,
        model: selectedModel,
        chainOfThought: skipChainOfThought ? false : useChainOfThought,
      });

      refetchConversation();
      refetchConversations();
    } catch (error) {
      Alert.alert("Error", "Failed to send message. Please try again.");
    } finally {
      setIsLoading(false);
      setLoadingAction(null);
      setPendingMessage("");
    }
  };

  const handleSkipToFastAnswer = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setUseChainOfThought(false);
  }, []);

  const handleCopyMessage = useCallback(async (content: string) => {
    await Clipboard.setStringAsync(content);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const handleMessageLongPress = useCallback((content: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Copy"],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) {
            handleCopyMessage(content);
          }
        }
      );
    } else {
      handleCopyMessage(content);
    }
  }, [handleCopyMessage]);

  const handleExportChat = useCallback(async () => {
    if (!currentConversation) return;
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const chatText = currentConversation.messages
      .map((m) => `${m.role === "user" ? "You" : "Assistant"}: ${m.content}`)
      .join("\n\n---\n\n");
    
    const fullText = `# ${currentConversation.title}\n\n${chatText}`;
    
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Copy All", "Share"],
          cancelButtonIndex: 0,
        },
        async (buttonIndex) => {
          if (buttonIndex === 1) {
            await Clipboard.setStringAsync(fullText);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } else if (buttonIndex === 2) {
            await Share.share({ message: fullText });
          }
        }
      );
    } else {
      await Share.share({ message: fullText });
    }
  }, [currentConversation]);

  const messages = currentConversation?.messages || [];

  const renderMessage = ({ item }: { item: Message }) => {
    const isUser = item.role === "user";
    
    if (isUser) {
      return (
        <Pressable 
          style={styles.userMessage}
          onLongPress={() => handleMessageLongPress(item.content)}
          delayLongPress={400}
        >
          <ThemedText style={[styles.messageText, { color: theme.textSecondary }]}>
            {item.content}
          </ThemedText>
        </Pressable>
      );
    }

    return (
      <Pressable 
        style={styles.assistantMessage}
        onLongPress={() => handleMessageLongPress(item.content)}
        delayLongPress={400}
      >
        <MarkdownText style={{ ...styles.messageText, color: theme.text }}>
          {item.content}
        </MarkdownText>
      </Pressable>
    );
  };

  const renderConversationItem = ({ item }: { item: Conversation }) => (
    <SwipeableRow onDelete={() => handleDeleteConversation(item.id)}>
      <Pressable
        style={styles.conversationItem}
        onPress={() => handleSelectConversation(item.id)}
      >
        <ThemedText 
          numberOfLines={1} 
          style={[
            styles.conversationTitle,
            currentConversationId === item.id && { color: theme.primaryAccent }
          ]}
        >
          {item.title}
        </ThemedText>
      </Pressable>
    </SwipeableRow>
  );

  const isWatchfulEye = settings.preset === "watchfuleye";
  const logoColor = settings.logoColor ?? (isDark ? "white" : "black");
  const logoSource = logoColor === "white"
    ? require("../../assets/images/logo-white.png")
    : require("../../assets/images/logo-dark.png");

  const hasCustomBackground = !!settings.backgroundImage;
  const blurIntensity = settings.backgroundBlur ?? 20;

  return (
    <GestureDetector gesture={edgeSwipeGesture}>
      <ThemedView style={styles.container}>
        {hasCustomBackground ? (
          <>
            <Image 
              source={{ uri: settings.backgroundImage }} 
              style={styles.customBackgroundImage}
              resizeMode="cover"
            />
            <BlurView
              intensity={blurIntensity}
              tint={isDark ? "dark" : "light"}
              style={styles.customBackgroundBlur}
            />
          </>
        ) : isWatchfulEye ? (
          <Image 
            source={logoSource} 
            style={styles.backgroundLogo}
            resizeMode="contain"
          />
        ) : null}
        <View
          style={[
            styles.header, 
            { 
              paddingTop: insets.top + Spacing.sm, 
              backgroundColor: theme.backgroundRoot,
            }
          ]}
        >
          <Pressable onPress={openDrawer} hitSlop={12}>
            <Feather name="menu" size={24} color={theme.text} />
          </Pressable>
          <View style={styles.headerCenter}>
            <ThemedText style={styles.headerTitle} numberOfLines={1}>
              {(currentConversation?.title || "new chat").toLowerCase()}
            </ThemedText>
            <ModelPicker selectedModel={selectedModel} onSelect={setSelectedModel} />
          </View>
          <View style={styles.headerRight}>
            {currentConversation ? (
              <Pressable onPress={handleExportChat} hitSlop={12} style={styles.headerButton}>
                <Feather name="share" size={20} color={theme.textSecondary} />
              </Pressable>
            ) : null}
            <Pressable onPress={handleNewChat} hitSlop={12}>
              <Feather name="plus" size={24} color={theme.text} />
            </Pressable>
          </View>
        </View>

        <KeyboardAvoidingView 
        style={styles.keyboardView} 
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        {messages.length > 0 ? (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={[
              styles.messagesList,
              { paddingTop: insets.top + 80, paddingBottom: insets.bottom + 80 }
            ]}
            inverted={false}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
            ListFooterComponent={
              isLoading && loadingAction ? (
                <ThinkingIndicator 
                  action={loadingAction} 
                  message={pendingMessage}
                  onSkip={loadingAction === "thinking" ? handleSkipToFastAnswer : undefined}
                />
              ) : null
            }
          />
        ) : (
          <View style={styles.emptyState}>
            {isLoading && loadingAction ? (
              <ThinkingIndicator 
                action={loadingAction} 
                message={pendingMessage}
                onSkip={loadingAction === "thinking" ? handleSkipToFastAnswer : undefined}
              />
            ) : (
              <>
                <ThemedText type="h2" style={styles.greeting}>
                  hi there
                </ThemedText>
                <ThemedText type="body" style={{ color: theme.textSecondary }}>
                  where should we start?
                </ThemedText>
              </>
            )}
          </View>
        )}

        <Reanimated.View
          style={[
            styles.inputArea, 
            { backgroundColor: theme.backgroundRoot },
            inputAnimatedStyle,
          ]}
        >
          {attachedFile ? (
            <View style={[styles.attachmentBadge, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="file" size={14} color={theme.textSecondary} />
              <ThemedText type="small" numberOfLines={1} style={styles.attachmentName}>
                {attachedFile.name}
              </ThemedText>
              <Pressable onPress={() => setAttachedFile(null)} hitSlop={8}>
                <Feather name="x" size={14} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <Pressable onPress={handlePickFile} style={styles.attachButton}>
              <Feather name="plus" size={20} color={theme.textSecondary} />
            </Pressable>
            <TextInput
              style={[styles.input, { color: theme.text }]}
              value={message}
              onChangeText={setMessage}
              placeholder="message"
              placeholderTextColor={theme.textSecondary}
              multiline
              maxLength={10000}
            />
            <Pressable
              onPress={handleSend}
              style={styles.sendButton}
              disabled={!message.trim() || isLoading}
            >
              <Feather name="arrow-up" size={18} color={message.trim() ? theme.primaryAccent : theme.textSecondary} />
            </Pressable>
          </View>
        </Reanimated.View>
      </KeyboardAvoidingView>

      {drawerOpen && (
        <Pressable style={styles.overlay} onPress={closeDrawer} />
      )}

      <Animated.View
        style={[
          styles.drawer,
          {
            backgroundColor: theme.backgroundRoot,
            transform: [{ translateX: drawerAnim }],
            paddingTop: insets.top,
          },
        ]}
      >
        <View style={styles.drawerHeader}>
          <ThemedText type="h3">Chats</ThemedText>
          <Pressable onPress={handleNewChat} hitSlop={12}>
            <Feather name="plus" size={22} color={theme.text} />
          </Pressable>
        </View>

        <FlatList
          data={conversations}
          renderItem={renderConversationItem}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.conversationsList}
          ListEmptyComponent={
            <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
              No chats yet
            </ThemedText>
          }
        />

        <View style={[styles.drawerFooter, { paddingBottom: insets.bottom + Spacing.sm }]}>
          <Pressable 
            style={styles.settingsRow} 
            onPress={() => {
              closeDrawer();
              navigation.navigate("Settings");
            }}
          >
            <Feather name="settings" size={18} color={theme.textSecondary} />
            <ThemedText style={{ color: theme.textSecondary, marginLeft: Spacing.sm }}>
              Settings
            </ThemedText>
          </Pressable>
        </View>
      </Animated.View>
      </ThemedView>
    </GestureDetector>
  );
}

function SwipeableRow({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  const translateX = useRef(new Animated.Value(0)).current;
  const { theme } = useTheme();

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dx) > 10,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dx < 0) {
          translateX.setValue(Math.max(gestureState.dx, -80));
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -50) {
          Animated.spring(translateX, {
            toValue: -80,
            useNativeDriver: true,
          }).start();
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  return (
    <View style={styles.swipeContainer}>
      <Pressable
        style={[styles.deleteButton, { backgroundColor: theme.destructive }]}
        onPress={onDelete}
      >
        <Feather name="trash-2" size={18} color="#fff" />
      </Pressable>
      <Animated.View
        style={{ transform: [{ translateX }], backgroundColor: theme.backgroundRoot }}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backgroundLogo: {
    position: "absolute",
    width: 200,
    height: 200,
    top: "50%",
    left: "50%",
    marginTop: -100,
    marginLeft: -100,
    opacity: 0.04,
    zIndex: 0,
  },
  customBackgroundImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
    zIndex: 0,
  },
  customBackgroundBlur: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    zIndex: 10,
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    marginHorizontal: Spacing.sm,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  headerButton: {
    padding: 2,
  },
  headerTitle: {
    textAlign: "center",
    marginBottom: 2,
    fontSize: 17,
    fontWeight: "500",
  },
  messagesList: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  userMessage: {
    alignSelf: "flex-end",
    maxWidth: "90%",
    marginBottom: Spacing.md,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
  },
  greeting: {
    marginBottom: Spacing.xs,
  },
  inputArea: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    zIndex: 10,
  },
  attachmentBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.xs,
    alignSelf: "flex-start",
    gap: Spacing.xs,
  },
  attachmentName: {
    maxWidth: 150,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  attachButton: {
    padding: Spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: 16,
    maxHeight: 120,
    paddingVertical: Spacing.sm,
  },
  sendButton: {
    padding: Spacing.sm,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  drawer: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: "80%",
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  conversationsList: {
    paddingHorizontal: Spacing.md,
  },
  conversationItem: {
    paddingVertical: Spacing.sm,
  },
  conversationTitle: {
    fontSize: 15,
  },
  emptyText: {
    textAlign: "center",
    marginTop: Spacing.xl,
  },
  drawerFooter: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  swipeContainer: {
    position: "relative",
  },
  deleteButton: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 80,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  assistantMessage: {
    alignSelf: "flex-start",
    maxWidth: "90%",
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
});
