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
  const { register, appleLogin, walletLogin } = useAuth();
  
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [walletInput, setWalletInput] = useState("");
  const [showWalletInput, setShowWalletInput] = useState(false);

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
        fullName: credential.fullName ? {
          givenName: credential.fullName.givenName ?? undefined,
          familyName: credential.fullName.familyName ?? undefined,
        } : null,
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

  const handleMetaMaskLogin = async () => {
    if (showWalletInput) {
      if (!walletInput.trim() || !walletInput.trim().startsWith("0x") || walletInput.trim().length !== 42) {
        setError("enter a valid ethereum wallet address");
        return;
      }

      setIsLoading(true);
      setError("");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const result = await walletLogin(walletInput.trim());

      setIsLoading(false);

      if (!result.success) {
        setError(result.error || "wallet sign in failed");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } else {
      setShowWalletInput(true);
      setError("");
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
            testID="input-username"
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
            testID="input-email"
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
            testID="input-password"
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>confirm password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
            testID="input-confirm-password"
          />

          {error ? (
            <ThemedText style={[styles.error, { color: theme.destructive }]}>{error}</ThemedText>
          ) : null}

          <Pressable
            style={styles.button}
            onPress={handleRegister}
            disabled={isLoading}
            testID="button-register"
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={theme.text} />
            ) : (
              <ThemedText style={[styles.buttonText, { color: theme.text }]}>create</ThemedText>
            )}
          </Pressable>

          <View style={styles.altLoginSection}>
            <ThemedText style={[styles.dividerText, { color: theme.textTertiary }]}>or</ThemedText>

            {Platform.OS === "ios" ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={8}
                style={styles.appleButton}
                onPress={handleAppleLogin}
              />
            ) : null}

            {showWalletInput ? (
              <View style={styles.walletSection}>
                <TextInput
                  style={[styles.walletInput, { color: theme.text, borderColor: theme.border }]}
                  value={walletInput}
                  onChangeText={setWalletInput}
                  placeholder="0x..."
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholderTextColor={theme.textTertiary}
                  editable={!isLoading}
                  testID="input-wallet"
                />
                <Pressable
                  style={[styles.walletButton, { backgroundColor: "#F6851B" }]}
                  onPress={handleMetaMaskLogin}
                  disabled={isLoading}
                  testID="button-wallet-submit"
                >
                  <ThemedText style={[styles.walletButtonText, { color: "#fff" }]}>connect wallet</ThemedText>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={[styles.metamaskButton, { borderColor: theme.border }]}
                onPress={handleMetaMaskLogin}
                disabled={isLoading}
                testID="button-metamask"
              >
                <ThemedText style={[styles.metamaskText, { color: "#F6851B" }]}>sign in with metamask</ThemedText>
              </Pressable>
            )}
          </View>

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
  altLoginSection: {
    alignItems: "center",
    marginTop: Spacing.xl,
    width: "100%",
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
    marginBottom: Spacing.md,
  },
  metamaskButton: {
    width: 240,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  metamaskText: {
    fontSize: 16,
    fontWeight: "500",
  },
  walletSection: {
    width: "100%",
    alignItems: "center",
    gap: Spacing.md,
  },
  walletInput: {
    fontSize: 14,
    fontWeight: "300",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    width: "100%",
    borderWidth: 1,
    borderRadius: 8,
    textAlign: "center",
  },
  walletButton: {
    width: 240,
    height: 44,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  walletButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing["2xl"],
  },
});
