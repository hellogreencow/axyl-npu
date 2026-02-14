import React, { useState, useRef, useCallback, useEffect, useMemo, useLayoutEffect } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  FlatList,
  Alert,
  Platform,
  Share,
  ActionSheetIOS,
  Image,
  Keyboard,
  Dimensions,
  Modal,
} from "react-native";
import Animated, { FadeIn, FadeOut, Layout, useAnimatedStyle, interpolate, Extrapolation, runOnJS, useSharedValue, withTiming } from "react-native-reanimated";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { SafeGlassView, safeIsLiquidGlassAvailable } from "@/lib/glassEffect";
import MaskedView from "@react-native-masked-view/masked-view";

import { Image as ExpoImage } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "@/lib/query-client";
import { generateResponse } from "@/lib/unifiedAI";
import type { AIMessage } from "@/lib/unifiedAI";
import { isAppleFoundationModelsAvailable, isModuleInstalled } from "@/lib/appleFoundationModels";
import { llamaService } from "@/lib/llamaService";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

import { ThemedText } from "@/components/ThemedText";
import { MarkdownText } from "@/components/MarkdownText";
import { ModelPicker } from "@/components/ModelPicker";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { CreditsModal } from "@/components/CreditsModal";
import { SwipeableDrawer } from "@/components/SwipeableDrawer";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing } from "@/constants/theme";
import {
  useConversation,
  useConversations,
  useCreateConversation,
  useSendMessage,
  useDeleteConversation,
} from "@/hooks/useConversations";
import type { Message, Conversation } from "@/types/chat";
import { ScrollView } from "react-native";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface MessageItemProps {
  item: Message;
  isNewMessage: boolean;
  theme: any;
  onLongPress: (content: string) => void;
  onImagePress: (url: string) => void;
}

const NewMessageWrapper = ({ children }: { children: React.ReactNode }) => {
  const opacity = useSharedValue(0);
  React.useEffect(() => {
    opacity.value = withTiming(1, { duration: 400 });
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
};

const MessageItem = React.memo(
  ({ item, isNewMessage, theme, onLongPress, onImagePress }: MessageItemProps) => {
    const isUser = item.role === "user";

    if (isUser) {
      return (
        <Pressable 
          style={styles.userMessage}
          onLongPress={() => onLongPress(item.content)}
          delayLongPress={400}
        >
          <ThemedText selectable style={[styles.messageText, { color: theme.textSecondary }]}>
            {item.content}
          </ThemedText>
        </Pressable>
      );
    }

    const messageContent = (
      <Pressable 
        style={styles.assistantMessage}
        onLongPress={() => onLongPress(item.content)}
        delayLongPress={400}
      >
        <MarkdownText 
          style={{ ...styles.messageText, color: theme.text }}
          onImagePress={onImagePress}
          selectable
        >
          {item.content}
        </MarkdownText>
      </Pressable>
    );

    if (isNewMessage) {
      return <NewMessageWrapper>{messageContent}</NewMessageWrapper>;
    }

    return messageContent;
  },
  (prevProps, nextProps) => {
    return (
      prevProps.item.id === nextProps.item.id &&
      prevProps.item.content === nextProps.item.content &&
      prevProps.isNewMessage === nextProps.isNewMessage
    );
  }
);

MessageItem.displayName = "MessageItem";


export default function MainChatScreen() {
  const { theme, settings, isDark } = useTheme();
  const { user, credits } = useAuth();
  const isMinimal = settings.preset === "oled";
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp>();
  const { height: keyboardHeight, progress: keyboardProgress } = useReanimatedKeyboardAnimation();

  const inputInnerPaddingStyle = useAnimatedStyle(() => {
    const bottomPadding = interpolate(
      keyboardProgress.value,
      [0, 1],
      [insets.bottom + Spacing.md, Spacing.sm],
      Extrapolation.CLAMP
    );
    return {
      paddingBottom: bottomPadding,
    };
  });

  const inputTranslateStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: keyboardHeight.value }],
  }));

  const listBottomStyle = useAnimatedStyle(() => ({
    marginBottom: Math.abs(keyboardHeight.value),
  }));

  const scrollRef = useRef<() => void>(() => {});

  const [currentConversationId, setCurrentConversationId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingAction, setLoadingAction] = useState<"thinking" | "searching" | "generating" | "generating_video" | null>(null);
  const [attachedFile, setAttachedFile] = useState<{ name: string; uri: string; type: 'image' | 'file'; mimeType?: string } | null>(null);
  const [selectedModel, setSelectedModel] = useState("x-ai/grok-4.1-fast");
  const [selectedVideoModel, setSelectedVideoModel] = useState("x-ai/grok-imagine-video");
  const [selectedImageModel, setSelectedImageModel] = useState("openai/dall-e-3");
  const defaultModelChecked = useRef(false);
  const [pendingMessage, setPendingMessage] = useState("");
  const [creditsModalVisible, setCreditsModalVisible] = useState(false);
  const [creditsModalType, setCreditsModalType] = useState<"out_of_credits" | "welcome_offer">("out_of_credits");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [optimisticMessage, setOptimisticMessage] = useState<Message | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const renderedMessageIds = useRef<Set<number>>(new Set());

  const WELCOME_OFFER_KEY = "@axyl_welcome_shown";
  const SCREEN_WIDTH = Dimensions.get("window").width;


  const { data: conversations = [], refetch: refetchConversations } = useConversations();
  const { data: currentConversation, refetch: refetchConversation } = useConversation(currentConversationId);
  const createConversation = useCreateConversation();
  const sendMessage = useSendMessage();
  const deleteConversation = useDeleteConversation();

  const flatListRef = useRef<FlatList>(null);
  const messagesLengthRef = useRef(0);

  useEffect(() => {
    if (defaultModelChecked.current) return;
    defaultModelChecked.current = true;
    try {
      if (Platform.OS === "ios" && isModuleInstalled()) {
        isAppleFoundationModelsAvailable().then((available) => {
          if (available) {
            setSelectedModel("apple:foundation-model");
          }
        }).catch(() => {});
      }
    } catch {
    }
  }, []);

  useEffect(() => {
    const checkWelcomeOffer = async () => {
      if (user) {
        const hasSeenWelcome = await AsyncStorage.getItem(WELCOME_OFFER_KEY);
        if (!hasSeenWelcome) {
          setTimeout(() => {
            setCreditsModalType("welcome_offer");
            setCreditsModalVisible(true);
            AsyncStorage.setItem(WELCOME_OFFER_KEY, "true");
          }, 1000);
        }
      }
    };
    checkWelcomeOffer();
  }, [user]);

  // Clear rendered message IDs when conversation changes for fresh animations
  useEffect(() => {
    renderedMessageIds.current.clear();
  }, [currentConversationId]);
  
  const handleNewChat = useCallback(() => {
    Keyboard.dismiss();
    setCurrentConversationId(null);
    setMessage("");
    renderedMessageIds.current.clear();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  const handleOpenDrawer = useCallback(() => {
    Keyboard.dismiss();
    setDrawerOpen(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const edgeSwipeStartX = useSharedValue(0);

  const openDrawerFromSwipe = useCallback(() => {
    setDrawerOpen(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const edgeSwipeGesture = Gesture.Pan()
    .activeOffsetX([10, 200])
    .failOffsetX([-10, -200])
    .failOffsetY([-15, 15])
    .onStart((event) => {
      edgeSwipeStartX.value = event.absoluteX - event.translationX;
    })
    .onEnd((event) => {
      if (edgeSwipeStartX.value < 50 && event.translationX > 25 && !drawerOpen) {
        runOnJS(openDrawerFromSwipe)();
      }
    });

  const handleSelectConversation = useCallback((id: number) => {
    Keyboard.dismiss();
    setCurrentConversationId(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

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
    const pickPhotos = async () => {
      try {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.8,
        });
        if (!result.canceled && result.assets[0]) {
          const asset = result.assets[0];
          const name = asset.fileName || `photo_${Date.now()}.jpg`;
          setAttachedFile({
            name,
            uri: asset.uri,
            type: 'image',
            mimeType: asset.mimeType || 'image/jpeg',
          });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } catch (error) {
        console.error("Image picker error:", error);
      }
    };

    const pickFiles = async () => {
      try {
        const result = await DocumentPicker.getDocumentAsync({
          type: "*/*",
          copyToCacheDirectory: true,
        });
        if (!result.canceled && result.assets[0]) {
          setAttachedFile({
            name: result.assets[0].name,
            uri: result.assets[0].uri,
            type: 'file',
            mimeType: result.assets[0].mimeType || undefined,
          });
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } catch (error) {
        console.error("File picker error:", error);
      }
    };

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Photos", "Files"],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) pickPhotos();
          else if (buttonIndex === 2) pickFiles();
        }
      );
    } else {
      Alert.alert("Attach", "Choose source", [
        { text: "Cancel", style: "cancel" },
        { text: "Photos", onPress: pickPhotos },
        { text: "Files", onPress: pickFiles },
      ]);
    }
  };

  const handleSend = async () => {
    if (!message.trim() || isLoading) return;

    setIsLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const userMessage = message.trim();
    setPendingMessage(userMessage);
    
    setLoadingAction("thinking");

    try {
      let uploadedUrl = "";
      const currentAttachedFile = attachedFile;

      if (currentAttachedFile?.type === 'image') {
        try {
          const formData = new FormData();
          formData.append('files', {
            uri: currentAttachedFile.uri,
            name: currentAttachedFile.name,
            type: currentAttachedFile.mimeType || 'image/jpeg',
          } as any);
          const uploadRes = await fetch(`${getApiUrl()}/api/upload`, {
            method: 'POST',
            body: formData,
          });
          if (uploadRes.ok) {
            const uploadData = await uploadRes.json();
            if (uploadData.files && uploadData.files.length > 0) {
              uploadedUrl = uploadData.files[0].url;
            }
          }
        } catch (uploadError) {
          console.error("Image upload error:", uploadError);
        }
      }

      const messageContent = currentAttachedFile
        ? `[Attached: ${currentAttachedFile.name}]\n\n${userMessage}`
        : userMessage;

      const imageAttachments = uploadedUrl && currentAttachedFile?.type === 'image'
        ? JSON.stringify([{ url: uploadedUrl, type: 'image', name: currentAttachedFile.name }])
        : undefined;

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
      
      setOptimisticMessage({
        id: Date.now(),
        conversationId: convId!,
        role: "user",
        content: messageContent,
        createdAt: new Date().toISOString(),
      });
      scrollToBottom();

      const isLocalModel = selectedModel.startsWith("local:");
      const isAppleModel = selectedModel.startsWith("apple:");
      const isSpecialRequest = false;

      if (isAppleModel && !isSpecialRequest) {
        await fetch(`${getApiUrl()}/api/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: messageContent,
            role: "user",
            skipAI: true,
          }),
        });

        const existingMessages: AIMessage[] = (currentConversation?.messages || []).map((m) => ({
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
        }));
        existingMessages.push({ role: "user", content: messageContent });

        const result = await generateResponse(existingMessages, {
          provider: "apple",
          systemPrompt: settings.customSystemPrompt,
          userId: user?.id,
        });

        await fetch(`${getApiUrl()}/api/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: result.text,
            role: "assistant",
            skipAI: true,
          }),
        });

        if (user?.id) {
          fetch(`${getApiUrl()}/api/memories/extract`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: existingMessages.map(m => ({ role: m.role, content: m.content })),
              userId: user.id,
            }),
          }).catch(() => {});
        }

        await refetchConversation();
        setOptimisticMessage(null);
        refetchConversations();
      } else if (isLocalModel && !isSpecialRequest) {
        const llamaAvailable = await llamaService.checkAvailability();
        if (!llamaAvailable) {
          Alert.alert(
            "Development Build Required",
            "Local models require a development build with native modules. Please switch to a cloud model.",
            [
              { text: "OK" },
              {
                text: "Use Cloud Model",
                onPress: () => setSelectedModel("google/gemini-2.5-flash"),
              },
            ]
          );
          setIsLoading(false);
          setLoadingAction(null);
          setPendingMessage("");
          setOptimisticMessage(null);
          return;
        }

        const localStatus = llamaService.getStatus();
        if (!localStatus.isLoaded) {
          try {
            const AsyncStorageMod = (await import("@react-native-async-storage/async-storage")).default;
            const storedId = await AsyncStorageMod.getItem("@jarvis/selected_local_model");
            if (storedId) {
              const { LOCAL_MODELS, isModelDownloaded } = await import("@/lib/localLLM");
              const model = LOCAL_MODELS.find((m) => m.id === storedId);
              if (model && await isModelDownloaded(model)) {
                const loaded = await llamaService.loadModel(model);
                if (!loaded) {
                  const status = llamaService.getStatus();
                  Alert.alert("Failed to Load Model", status.error || "Could not load the local model. Please try again from the Local Models screen.");
                  setIsLoading(false);
                  setLoadingAction(null);
                  setPendingMessage("");
                  setOptimisticMessage(null);
                  return;
                }
              } else {
                Alert.alert("No Model Available", "Please download and select a model from the Local Models screen.");
                setIsLoading(false);
                setLoadingAction(null);
                setPendingMessage("");
                setOptimisticMessage(null);
                return;
              }
            } else {
              Alert.alert("No Model Selected", "Please select a model from the Local Models screen.");
              setIsLoading(false);
              setLoadingAction(null);
              setPendingMessage("");
              setOptimisticMessage(null);
              return;
            }
          } catch (loadError) {
            Alert.alert("Failed to Load Model", loadError instanceof Error ? loadError.message : "Could not load the local model.");
            setIsLoading(false);
            setLoadingAction(null);
            setPendingMessage("");
            setOptimisticMessage(null);
            return;
          }
        }

        await fetch(`${getApiUrl()}/api/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: messageContent,
            role: "user",
            skipAI: true,
          }),
        });

        const existingMessages: AIMessage[] = (currentConversation?.messages || []).map((m) => ({
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
        }));
        existingMessages.push({ role: "user", content: messageContent });

        const result = await generateResponse(existingMessages, {
          provider: "local",
          model: selectedModel.replace("local:", ""),
          systemPrompt: settings.customSystemPrompt,
          userId: user?.id,
        });

        await fetch(`${getApiUrl()}/api/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: result.text,
            role: "assistant",
            skipAI: true,
          }),
        });

        if (user?.id) {
          fetch(`${getApiUrl()}/api/memories/extract`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: existingMessages.map(m => ({ role: m.role, content: m.content })),
              userId: user.id,
            }),
          }).catch(() => {});
        }

        await refetchConversation();
        setOptimisticMessage(null);
        refetchConversations();
      } else {
        const response = await sendMessage.mutateAsync({
          conversationId: convId!,
          content: messageContent,
          model: selectedModel,
          imageModel: selectedImageModel,
          videoModel: selectedVideoModel,
          userId: user?.id,
          customSystemPrompt: settings.customSystemPrompt,
          attachments: imageAttachments,
        });

        if (response.modelUsed && response.modelUsed !== selectedModel) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }

        if (response.actionType === "image") {
          setLoadingAction("generating");
        } else if (response.actionType === "web_search") {
          setLoadingAction("searching");
        }

        if (response.actionType === "video_pending" && response.videoMessageId) {
          setLoadingAction("generating_video");
          setPendingMessage("generating video, this takes 1-2 minutes...");
          await refetchConversation();
          setOptimisticMessage(null);
          refetchConversations();

          const pollVideoStatus = async () => {
            for (let attempt = 0; attempt < 60; attempt++) {
              await new Promise(resolve => setTimeout(resolve, 5000));
              await refetchConversation();
              const updated = await refetchConversation();
              const videoMsg = updated?.data?.messages?.find((m: any) => m.id === response.videoMessageId);
              if (videoMsg && videoMsg.content && !videoMsg.content.includes("takes 1-2 minutes")) {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setIsLoading(false);
                setLoadingAction(null);
                setPendingMessage("");
                return;
              }
            }
            setIsLoading(false);
            setLoadingAction(null);
            setPendingMessage("");
          };
          pollVideoStatus();
          return;
        }

        await refetchConversation();
        setOptimisticMessage(null);
        refetchConversations();
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (errorMessage.includes("402") || errorMessage.includes("insufficient credits") || errorMessage.includes("quota exceeded")) {
        setCreditsModalType("out_of_credits");
        setCreditsModalVisible(true);
      } else if (
        errorMessage.includes("Apple Intelligence requires") ||
        errorMessage.includes("No local model loaded")
      ) {
        Alert.alert("Model Unavailable", errorMessage, [
          { text: "Cancel", style: "cancel" },
          {
            text: "Use Cloud Model",
            onPress: () => {
              setSelectedModel("google/gemini-2.5-flash");
            },
          },
        ]);
      } else if (errorMessage.includes("timeout") || errorMessage.includes("network") || errorMessage.includes("fetch") || errorMessage.includes("ETIMEDOUT")) {
        Alert.alert("Connection Issue", "Couldn't reach the server. Check your internet and try again.");
      } else if (errorMessage.includes("rate limit") || errorMessage.includes("Too many requests") || errorMessage.includes("429")) {
        Alert.alert("Slow Down", "Too many requests. Wait a moment and try again.");
      } else if (errorMessage.includes("not found") || errorMessage.includes("does not exist") || errorMessage.includes("invalid model") || errorMessage.includes("unavailable")) {
        Alert.alert("Model Unavailable", "That model isn't available right now. Try picking a different one.", [
          { text: "OK", style: "cancel" },
          {
            text: "Switch Model",
            onPress: () => {
              setSelectedModel("google/gemini-2.5-flash");
            },
          },
        ]);
      } else {
        Alert.alert("Couldn't Send", errorMessage.length > 20 && errorMessage.length < 200 ? errorMessage : "Something went wrong. Try sending again or switch to a different model.", [
          { text: "Try Again", style: "cancel" },
          {
            text: "Switch Model",
            onPress: () => {
              setSelectedModel("google/gemini-2.5-flash");
            },
          },
        ]);
      }
    } finally {
      setIsLoading(false);
      setLoadingAction(null);
      setPendingMessage("");
      setOptimisticMessage(null);
    }
  };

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

  const IMAGE_MODEL_OPTIONS = [
    { id: "openai/dall-e-3", name: "DALL-E 3" },
    { id: "stability/sdxl", name: "SDXL" },
    { id: "black-forest-labs/flux-1.1-pro", name: "Flux Pro" },
  ];

  const VIDEO_MODEL_OPTIONS = [
    { id: "x-ai/grok-imagine-video", name: "Grok Video" },
    { id: "google/veo-2.0", name: "Veo 2" },
  ];

  const handleMediaModelSelect = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const currentImageName = IMAGE_MODEL_OPTIONS.find(m => m.id === selectedImageModel)?.name || "DALL-E 3";
    const currentVideoName = VIDEO_MODEL_OPTIONS.find(m => m.id === selectedVideoModel)?.name || "Grok Video";

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: `Image: ${currentImageName} | Video: ${currentVideoName}`,
          options: [
            "Cancel",
            ...IMAGE_MODEL_OPTIONS.map(m => `Image: ${m.name}${m.id === selectedImageModel ? " (selected)" : ""}`),
            ...VIDEO_MODEL_OPTIONS.map(m => `Video: ${m.name}${m.id === selectedVideoModel ? " (selected)" : ""}`),
          ],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) return;
          const imageCount = IMAGE_MODEL_OPTIONS.length;
          if (buttonIndex <= imageCount) {
            setSelectedImageModel(IMAGE_MODEL_OPTIONS[buttonIndex - 1].id);
          } else {
            setSelectedVideoModel(VIDEO_MODEL_OPTIONS[buttonIndex - 1 - imageCount].id);
          }
        }
      );
    } else {
      const allOptions = [
        ...IMAGE_MODEL_OPTIONS.map(m => ({
          text: `Image: ${m.name}${m.id === selectedImageModel ? " (selected)" : ""}`,
          onPress: () => setSelectedImageModel(m.id),
        })),
        ...VIDEO_MODEL_OPTIONS.map(m => ({
          text: `Video: ${m.name}${m.id === selectedVideoModel ? " (selected)" : ""}`,
          onPress: () => setSelectedVideoModel(m.id),
        })),
      ];
      Alert.alert(
        "Media Models",
        `Image: ${currentImageName}\nVideo: ${currentVideoName}`,
        [
          ...allOptions,
          { text: "Cancel", style: "cancel" },
        ]
      );
    }
  }, [selectedImageModel, selectedVideoModel]);

  const headerContentHeight = 44;
  const totalHeaderHeight = insets.top + headerContentHeight;

  const fetchedMessages = currentConversation?.messages || [];
  // Include optimistic message if it exists and isn't already in fetched messages
  // Check if optimistic message content already exists in fetched messages (prevent duplicates)
  const messages = optimisticMessage && !fetchedMessages.some(m => 
    m.role === optimisticMessage.role && m.content === optimisticMessage.content
  )
    ? [...fetchedMessages, optimisticMessage]
    : fetchedMessages;

  const scrollToBottom = useCallback((animated = true) => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated });
    }, 50);
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated });
    }, 250);
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated });
    }, 500);
  }, []);

  useEffect(() => {
    if (messages.length > 0 && messages.length !== messagesLengthRef.current) {
      messagesLengthRef.current = messages.length;
      scrollToBottom();
    }
  }, [messages.length, scrollToBottom]);

  useEffect(() => {
    if (messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg) {
        scrollToBottom();
      }
    }
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (isLoading) {
      scrollToBottom();
    }
  }, [isLoading, scrollToBottom]);

  scrollRef.current = scrollToBottom;

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => {
        setTimeout(() => scrollRef.current?.(), 150);
      }
    );
    return () => {
      showSub.remove();
    };
  }, []);

  const renderMessage = ({ item }: { item: Message }) => {
    // Only animate messages that haven't been rendered before
    const isNewMessage = !renderedMessageIds.current.has(item.id);
    if (isNewMessage) {
      renderedMessageIds.current.add(item.id);
    }

    return (
      <MessageItem
        item={item}
        isNewMessage={isNewMessage}
        theme={theme}
        onLongPress={handleMessageLongPress}
        onImagePress={(url) => setSelectedImageUrl(url)}
      />
    );
  };

  const isWatchfulEye = settings.preset === "watchfuleye";
  const logoColor = settings.logoColor ?? (isDark ? "white" : "black");
  const logoSource = logoColor === "white"
    ? require("../../assets/images/logo-white.png")
    : require("../../assets/images/logo-dark.png");

  const hasCustomBackground = !!settings.backgroundImage;
  const blurIntensity = settings.backgroundBlur ?? 20;

  const backgroundColor = settings.customBackground || theme.backgroundRoot;

  return (
    <GestureDetector gesture={edgeSwipeGesture}>
    <View style={[styles.container, { backgroundColor: hasCustomBackground ? "transparent" : backgroundColor }]}>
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

      <Animated.FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item: Message) => item.id.toString()}
        style={[styles.keyboardView, listBottomStyle]}
        contentContainerStyle={[
          styles.messagesList,
          { paddingTop: totalHeaderHeight + Spacing.xl + Spacing.md, paddingBottom: insets.bottom + 80 + Spacing.md },
          messages.length === 0 ? { flex: 1 } : undefined,
        ]}
        inverted={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (isLoading || optimisticMessage || messages.length > 0) {
            scrollToBottom();
          }
        }}
        removeClippedSubviews={Platform.OS !== 'web'}
        maxToRenderPerBatch={8}
        windowSize={7}
        initialNumToRender={12}
        updateCellsBatchingPeriod={50}
        ListEmptyComponent={
          !isLoading ? (
            <Pressable style={styles.emptyState} onPress={Keyboard.dismiss}>
              <View style={styles.emptyStateContent}>
                <ThemedText type="h2" style={styles.greeting}>
                  hi there
                </ThemedText>
                <ThemedText type="body" style={{ color: theme.textSecondary }}>
                  where should we start?
                </ThemedText>
              </View>
            </Pressable>
          ) : null
        }
        ListFooterComponent={
          isLoading && loadingAction ? (
            <ThinkingIndicator 
              action={loadingAction} 
              message={pendingMessage}
            />
          ) : null
        }
      />

      <Animated.View style={[styles.inputWrapper, inputTranslateStyle]}>
        <MaskedView
          style={StyleSheet.absoluteFill}
          maskElement={
            <LinearGradient
              colors={['transparent', '#000', '#000']}
              locations={[0, 0.4, 1]}
              style={StyleSheet.absoluteFill}
            />
          }
        >
          <BlurView
            intensity={Platform.OS === 'ios' ? 25 : 80}
            tint={isDark ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
        </MaskedView>
        <Animated.View style={[styles.inputBlurInner, inputInnerPaddingStyle]}>
          {attachedFile ? (
            <View style={[styles.attachmentBadge, { backgroundColor: theme.backgroundSecondary + "80" }]}>
              {attachedFile.type === 'image' ? (
                <ExpoImage source={{ uri: attachedFile.uri }} style={{ width: 32, height: 32, borderRadius: 6 }} contentFit="cover" />
              ) : (
                <Feather name="file" size={14} color={theme.textSecondary} />
              )}
              <ThemedText type="small" numberOfLines={1} style={styles.attachmentName}>
                {attachedFile.name}
              </ThemedText>
              <Pressable onPress={() => setAttachedFile(null)} hitSlop={8}>
                <Feather name="x" size={14} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <Pressable onPress={handlePickFile} style={styles.attachButton} testID="button-attach">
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
              testID="input-message"
              autoFocus={false}
              blurOnSubmit={false}
              onSubmitEditing={() => handleSend()}
            />
            <Pressable
              onPress={() => handleSend()}
              style={styles.sendButton}
              disabled={!message.trim() || isLoading}
              testID="button-send"
            >
              <Feather name="arrow-up" size={18} color={message.trim() ? theme.primaryAccent : theme.textSecondary} />
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>

      <View style={[styles.headerOverlay, { height: totalHeaderHeight + 32 }]} pointerEvents="box-none">
        <MaskedView
          style={StyleSheet.absoluteFill}
          maskElement={
            <LinearGradient
              colors={['#000', '#000', 'transparent']}
              locations={[0, 0.7, 1]}
              style={StyleSheet.absoluteFill}
            />
          }
        >
          <BlurView
            intensity={Platform.OS === 'ios' ? 25 : 80}
            tint={isDark ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
        </MaskedView>
        <View style={[styles.headerContent, { paddingTop: insets.top }]} pointerEvents="box-none">
          {Platform.OS === "ios" && safeIsLiquidGlassAvailable() && settings.liquidGlassEnabled !== false ? (
            <SafeGlassView style={styles.glassButton}>
              <Pressable onPress={handleOpenDrawer} style={styles.glassButtonInner}>
                <Feather name="menu" size={20} color={theme.text} />
              </Pressable>
            </SafeGlassView>
          ) : (
            <Pressable onPress={handleOpenDrawer} style={styles.headerButton}>
              <Feather name="menu" size={20} color={theme.text} />
            </Pressable>
          )}
          <ModelPicker selectedModel={selectedModel} onSelect={setSelectedModel} />
          <View style={styles.headerRightContainer}>
            {Platform.OS === "ios" && safeIsLiquidGlassAvailable() && settings.liquidGlassEnabled !== false ? (
              <SafeGlassView style={styles.glassButton}>
                <Pressable onPress={handleMediaModelSelect} style={styles.glassButtonInner}>
                  <Feather name="sliders" size={16} color={theme.text} />
                </Pressable>
              </SafeGlassView>
            ) : (
              <Pressable onPress={handleMediaModelSelect} style={styles.headerButton}>
                <Feather name="sliders" size={16} color={theme.text} />
              </Pressable>
            )}
            {currentConversation ? (
              Platform.OS === "ios" && safeIsLiquidGlassAvailable() && settings.liquidGlassEnabled !== false ? (
                <SafeGlassView style={styles.glassButton}>
                  <Pressable onPress={handleExportChat} style={styles.glassButtonInner}>
                    <Feather name="share" size={16} color={theme.text} />
                  </Pressable>
                </SafeGlassView>
              ) : (
                <Pressable onPress={handleExportChat} style={styles.headerButton}>
                  <Feather name="share" size={16} color={theme.text} />
                </Pressable>
              )
            ) : null}
            {Platform.OS === "ios" && safeIsLiquidGlassAvailable() && settings.liquidGlassEnabled !== false ? (
              <SafeGlassView style={styles.glassButton}>
                <Pressable onPress={handleNewChat} style={styles.glassButtonInner}>
                  <Feather name="plus" size={20} color={theme.text} />
                </Pressable>
              </SafeGlassView>
            ) : (
              <Pressable onPress={handleNewChat} style={styles.headerButton}>
                <Feather name="plus" size={20} color={theme.text} />
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <CreditsModal
        visible={creditsModalVisible}
        onClose={() => setCreditsModalVisible(false)}
        type={creditsModalType}
      />

      <SwipeableDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        conversations={conversations}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        credits={credits ? parseInt(credits.credits, 10) : undefined}
        subscriptionTier={credits?.subscriptionTier}
      />

      <Modal
        visible={!!selectedImageUrl}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedImageUrl(null)}
      >
        <Pressable 
          style={styles.imageModalOverlay}
          onPress={() => setSelectedImageUrl(null)}
        >
          <BlurView intensity={80} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
          <View style={styles.imageModalContent}>
            {selectedImageUrl ? (
              <Image
                source={{ uri: selectedImageUrl }}
                style={styles.imageModalImage}
                resizeMode="contain"
              />
            ) : null}
            <View style={styles.imageModalActions}>
              <Pressable
                style={[styles.imageModalButton, { backgroundColor: theme.primaryAccent }]}
                onPress={async () => {
                  if (selectedImageUrl) {
                    try {
                      if (Platform.OS === "web") {
                        await Clipboard.setStringAsync(selectedImageUrl);
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        Alert.alert("Copied", "Image URL copied to clipboard.");
                        return;
                      }
                      const MediaLibrary = await import("expo-media-library");
                      const { status } = await MediaLibrary.requestPermissionsAsync();
                      if (status !== "granted") {
                        Alert.alert("Permission needed", "Please allow access to save images.");
                        return;
                      }
                      const filename = `axyl-image-${Date.now()}.png`;
                      const fileUri = FileSystem.cacheDirectory + filename;
                      if (selectedImageUrl.startsWith("data:image")) {
                        const base64Data = selectedImageUrl.split(",")[1];
                        await FileSystem.writeAsStringAsync(fileUri, base64Data, {
                          encoding: FileSystem.EncodingType.Base64,
                        });
                      } else {
                        await FileSystem.downloadAsync(selectedImageUrl, fileUri);
                      }
                      await MediaLibrary.saveToLibraryAsync(fileUri);
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      Alert.alert("Saved", "Image saved to your photo library.");
                    } catch (e) {
                      Alert.alert("Error", "Could not save image");
                    }
                  }
                }}
              >
                <Feather name="download" size={18} color="#fff" />
                <ThemedText style={styles.imageModalButtonText}>Save</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.imageModalButton, { backgroundColor: theme.backgroundSecondary }]}
                onPress={() => setSelectedImageUrl(null)}
              >
                <Feather name="x" size={18} color={theme.text} />
                <ThemedText style={[styles.imageModalButtonText, { color: theme.text }]}>Close</ThemedText>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
    </GestureDetector>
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
    borderRadius: 32,
    opacity: 0.15,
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
    zIndex: 5,
  },
  inputWrapper: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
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
  headerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
  },
  headerContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
  },
  headerButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  glassButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: "hidden",
  },
  glassButtonInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerRightContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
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
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xl,
  },
  emptyStateContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyStateThinking: {
    alignSelf: "flex-start",
    marginBottom: Spacing.md,
  },
  greeting: {
    marginBottom: Spacing.xs,
  },
  inputContainer: {
  },
  inputBlurInner: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
  },
  inputBlur: {
    paddingHorizontal: Spacing.md,
  },
  inputArea: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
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
  assistantMessage: {
    alignSelf: "flex-start",
    maxWidth: "90%",
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  imageModalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  imageModalContent: {
    width: "90%",
    maxHeight: "80%",
    alignItems: "center",
  },
  imageModalImage: {
    width: "100%",
    height: 400,
    borderRadius: 12,
  },
  imageModalActions: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.lg,
  },
  imageModalButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: 20,
  },
  imageModalButtonText: {
    color: "#fff",
    fontWeight: "600",
  },
});
