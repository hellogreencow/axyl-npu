import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "ResetPassword">;
  route: RouteProp<AuthStackParamList, "ResetPassword">;
};

export default function ResetPasswordScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { token } = route.params;
  
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleSubmit = async () => {
    if (password.length < 6) {
      setStatus("error");
      setMessage("password must be at least 6 characters");
      return;
    }
    if (password !== confirmPassword) {
      setStatus("error");
      setMessage("passwords don't match");
      return;
    }

    setStatus("loading");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/auth/reset-password", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const data = await response.json();

      if (response.ok) {
        setStatus("success");
        setMessage("password updated successfully");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setStatus("error");
        setMessage(data.error || "reset failed");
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
        <ThemedText style={[styles.title, { color: theme.text }]}>reset password</ThemedText>
        
        <View style={styles.form}>
          <ThemedText style={[styles.label, { color: theme.textTertiary }]}>new password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, borderBottomColor: theme.border }]}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={status !== "loading" && status !== "success"}
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>confirm password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, borderBottomColor: theme.border }]}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={status !== "loading" && status !== "success"}
          />

          {message ? (
            <ThemedText style={[styles.message, { color: status === "success" ? theme.primaryAccent : theme.destructive }]}>
              {message}
            </ThemedText>
          ) : null}

          {status !== "success" ? (
            <Pressable
              style={styles.button}
              onPress={handleSubmit}
              disabled={status === "loading"}
            >
              {status === "loading" ? (
                <ActivityIndicator size="small" color={theme.text} />
              ) : (
                <ThemedText style={[styles.buttonText, { color: theme.text }]}>update password</ThemedText>
              )}
            </Pressable>
          ) : (
            <Pressable
              style={styles.button}
              onPress={() => navigation.navigate("Login")}
            >
              <ThemedText style={[styles.buttonText, { color: theme.text }]}>back to login</ThemedText>
            </Pressable>
          )}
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
});
