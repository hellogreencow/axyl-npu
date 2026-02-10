import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as AppleAuthentication from "expo-apple-authentication";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing } from "@/constants/theme";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "Register">;
};

export default function RegisterScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const { register, appleLogin } = useAuth();
  
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleRegister = async () => {
    if (!username.trim()) {
      setError("enter a username");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("enter a valid email");
      return;
    }
    if (password.length < 6) {
      setError("password must be at least 6 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("passwords don't match");
      return;
    }

    setIsLoading(true);
    setError("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const result = await register(username.trim(), email.trim().toLowerCase(), password);
    
    setIsLoading(false);
    
    if (!result.success) {
      setError(result.error || "registration failed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleAppleLogin = async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        setError("apple sign in failed");
        return;
      }

      setIsLoading(true);
      setError("");

      const result = await appleLogin({
        identityToken: credential.identityToken,
        fullName: credential.fullName,
        email: credential.email,
      });

      setIsLoading(false);

      if (!result.success) {
        setError(result.error || "apple sign in failed");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch (e: any) {
      if (e.code === "ERR_REQUEST_CANCELED") {
        return;
      }
      setError("apple sign in failed");
    }
  };

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView 
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + Spacing.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <ThemedText style={[styles.title, { color: theme.text }]}>create account</ThemedText>
        
        <View style={styles.form}>
          <ThemedText style={[styles.label, { color: theme.textTertiary }]}>username</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>email</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>confirm password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
          />

          {error ? (
            <ThemedText style={[styles.error, { color: theme.destructive }]}>{error}</ThemedText>
          ) : null}

          <Pressable
            style={styles.button}
            onPress={handleRegister}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={theme.text} />
            ) : (
              <ThemedText style={[styles.buttonText, { color: theme.text }]}>create</ThemedText>
            )}
          </Pressable>

          {Platform.OS === "ios" ? (
            <View style={styles.appleSection}>
              <ThemedText style={[styles.dividerText, { color: theme.textTertiary }]}>or</ThemedText>
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={8}
                style={styles.appleButton}
                onPress={handleAppleLogin}
              />
            </View>
          ) : null}

          <View style={styles.loginRow}>
            <ThemedText style={{ color: theme.textTertiary }}>already have an account? </ThemedText>
            <Pressable onPress={() => navigation.goBack()}>
              <ThemedText style={{ color: theme.text }}>login</ThemedText>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.xl,
  },
  title: {
    fontSize: 26,
    fontWeight: "300",
    textAlign: "center",
    marginBottom: 40,
    flexShrink: 0,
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
  },
  error: {
    fontSize: 14,
    marginTop: Spacing.lg,
  },
  button: {
    marginTop: Spacing["2xl"],
    paddingVertical: Spacing.lg,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 18,
    fontWeight: "500",
  },
  appleSection: {
    alignItems: "center",
    marginTop: Spacing.xl,
  },
  dividerText: {
    fontSize: 14,
    fontWeight: "300",
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  appleButton: {
    width: 240,
    height: 48,
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing["2xl"],
  },
});
