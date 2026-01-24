import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "ForgotPassword">;
};

export default function ForgotPasswordScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleSubmit = async () => {
    if (!email.trim() || !email.includes("@")) {
      setStatus("error");
      setMessage("enter a valid email");
      return;
    }

    setStatus("loading");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/auth/forgot-password", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });

      const data = await response.json();

      if (response.ok) {
        setStatus("sent");
        setMessage("check your email for reset instructions");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setStatus("error");
        setMessage(data.error || "something went wrong");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch (error) {
      setStatus("error");
      setMessage("connection failed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={[styles.content, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + Spacing.xl }]}>
        <ThemedText style={[styles.title, { color: theme.text }]}>forgot password</ThemedText>
        
        <ThemedText style={[styles.subtitle, { color: theme.textSecondary }]}>
          enter your email and we'll send you a reset link
        </ThemedText>

        <View style={styles.form}>
          <ThemedText style={[styles.label, { color: theme.textTertiary }]}>email</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, borderBottomColor: theme.border }]}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholderTextColor={theme.textTertiary}
            editable={status !== "loading" && status !== "sent"}
          />

          {message ? (
            <ThemedText style={[styles.message, { color: status === "sent" ? theme.primaryAccent : theme.destructive }]}>
              {message}
            </ThemedText>
          ) : null}

          {status !== "sent" ? (
            <Pressable
              style={styles.button}
              onPress={handleSubmit}
              disabled={status === "loading"}
            >
              {status === "loading" ? (
                <ActivityIndicator size="small" color={theme.text} />
              ) : (
                <ThemedText style={[styles.buttonText, { color: theme.text }]}>send reset link</ThemedText>
              )}
            </Pressable>
          ) : null}

          <Pressable
            style={styles.link}
            onPress={() => navigation.goBack()}
          >
            <ThemedText style={[styles.linkText, { color: theme.textTertiary }]}>back to login</ThemedText>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  title: {
    fontSize: 28,
    fontWeight: "300",
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: 40,
  },
  form: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    marginBottom: Spacing.xs,
  },
  input: {
    fontSize: 18,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  message: {
    fontSize: 14,
    marginTop: Spacing.lg,
  },
  button: {
    marginTop: Spacing.xxl,
    paddingVertical: Spacing.lg,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 18,
    fontWeight: "500",
  },
  link: {
    marginTop: Spacing.xl,
    alignItems: "center",
  },
  linkText: {
    fontSize: 14,
  },
});
