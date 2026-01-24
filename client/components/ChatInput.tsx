import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, Platform, ScrollView, Image } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

export interface AttachedFile {
  name: string;
  uri: string;
  type?: string;
  size?: number;
}

interface ChatInputProps {
  onSend: (message: string, attachedFiles?: AttachedFile[]) => void;
  isLoading?: boolean;
  placeholder?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ChatInput({ onSend, isLoading = false, placeholder = "Ask Jarvis" }: ChatInputProps) {
  const { theme } = useTheme();
  const [message, setMessage] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const scale = useSharedValue(1);

  const canSend = (message.trim().length > 0 || attachedFiles.length > 0) && !isLoading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePickFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (!result.canceled && result.assets) {
        const newFiles = result.assets.map((asset) => ({
          name: asset.name,
          uri: asset.uri,
          type: asset.mimeType,
          size: asset.size,
        }));
        setAttachedFiles((prev) => [...prev, ...newFiles]);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (error) {
      console.error("File picker error:", error);
    }
  };

  const handlePickImages = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets) {
        const newFiles = result.assets.map((asset) => ({
          name: asset.fileName || `image_${Date.now()}.jpg`,
          uri: asset.uri,
          type: asset.mimeType || 'image/jpeg',
          size: asset.fileSize,
        }));
        setAttachedFiles((prev) => [...prev, ...newFiles]);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (error) {
      console.error("Image picker error:", error);
    }
  };

  const handleRemoveFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleSend = () => {
    if (!canSend) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSend(message.trim(), attachedFiles.length > 0 ? attachedFiles : undefined);
    setMessage("");
    setAttachedFiles([]);
  };

  const isImage = (type?: string) => type?.startsWith('image/');

  const handlePressIn = () => {
    if (canSend) {
      scale.value = withSpring(0.92, { damping: 15, stiffness: 200 });
    }
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <View style={styles.inputWrapper}>
        {attachedFiles.length > 0 ? (
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            style={styles.attachmentsScroll}
            contentContainerStyle={styles.attachmentsContainer}
          >
            {attachedFiles.map((file, index) => (
              <View key={index} style={[styles.attachmentBadge, { backgroundColor: theme.backgroundSecondary }]}>
                {isImage(file.type) ? (
                  <Image source={{ uri: file.uri }} style={styles.attachmentThumbnail} />
                ) : (
                  <Feather name="file" size={14} color={theme.textSecondary} />
                )}
                <ThemedText type="small" style={styles.attachmentName} numberOfLines={1}>
                  {file.name}
                </ThemedText>
                <Pressable onPress={() => handleRemoveFile(index)} hitSlop={8}>
                  <Feather name="x" size={14} color={theme.textSecondary} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        ) : null}

        <View style={[styles.inputContainer, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
          <Pressable onPress={handlePickFiles} style={styles.attachButton} hitSlop={8}>
            <Feather name="plus" size={22} color={theme.textSecondary} />
          </Pressable>
          <Pressable onPress={handlePickImages} style={styles.attachButton} hitSlop={8}>
            <Feather name="image" size={20} color={theme.textSecondary} />
          </Pressable>

          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={message}
            onChangeText={setMessage}
            placeholder={placeholder}
            placeholderTextColor={theme.textTertiary}
            multiline
            maxLength={4000}
            editable={!isLoading}
            testID="chat-input"
          />

          <AnimatedPressable
            onPress={handleSend}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={!canSend}
            style={[
              styles.sendButton,
              { backgroundColor: canSend ? theme.primaryAccent : theme.backgroundSecondary },
              animatedStyle,
            ]}
            testID="send-button"
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Feather 
                name="arrow-up" 
                size={18} 
                color={canSend ? "#FFFFFF" : theme.textTertiary} 
              />
            )}
          </AnimatedPressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  inputWrapper: {
    maxWidth: 800,
    alignSelf: "center",
    width: "100%",
  },
  attachmentsScroll: {
    marginBottom: Spacing.sm,
  },
  attachmentsContainer: {
    gap: Spacing.sm,
  },
  attachmentBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    gap: Spacing.xs,
  },
  attachmentThumbnail: {
    width: 24,
    height: 24,
    borderRadius: 4,
  },
  attachmentName: {
    maxWidth: 120,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Platform.OS === "ios" ? Spacing.xs : 2,
    minHeight: 48,
  },
  attachButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    maxHeight: 120,
    paddingVertical: Platform.OS === "ios" ? Spacing.sm : Spacing.xs,
  },
  sendButton: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
