import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/query-client";
import { Spacing } from "@/constants/theme";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "Login">;
};

export default function LoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { login } = useAuth();
  
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [debugUrl, setDebugUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError("enter username and password");
      return;
    }

    setIsLoading(true);
    setError("");
    setDebugUrl("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const apiUrl = getApiUrl();
      setDebugUrl(apiUrl);
    } catch (e) {
      // Ignore
    }

    const result = await login(username.trim(), password.trim());
    
    setIsLoading(false);
    
    if (!result.success) {
      setError(result.error || "login failed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.xl }]}>
        <View style={styles.center}>
          <ThemedText style={[styles.title, { color: theme.text }]}>axyl</ThemedText>
          
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={username}
            onChangeText={setUsername}
            placeholder="user"
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
            textAlign="center"
          />

          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={password}
            onChangeText={setPassword}
            placeholder="pass"
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
            textAlign="center"
          />

          {error ? (
            <View>
              <ThemedText style={[styles.error, { color: theme.destructive }]}>{error}</ThemedText>
              {debugUrl ? (
                <ThemedText style={[styles.debugUrl, { color: theme.textTertiary }]}>
                  api: {debugUrl}
                </ThemedText>
              ) : null}
            </View>
          ) : null}

          <Pressable
            style={styles.button}
            onPress={handleLogin}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={theme.text} />
            ) : (
              <ThemedText style={[styles.buttonText, { color: theme.text }]}>enter</ThemedText>
            )}
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Pressable
            style={styles.link}
            onPress={() => navigation.navigate("ForgotPassword")}
          >
            <ThemedText style={[styles.linkText, { color: theme.textTertiary }]}>forgot password?</ThemedText>
          </Pressable>

          <View style={styles.registerRow}>
            <ThemedText style={{ color: theme.textTertiary }}>new here? </ThemedText>
            <Pressable onPress={() => navigation.navigate("Register")}>
              <ThemedText style={{ color: theme.text }}>create account</ThemedText>
            </Pressable>
          </View>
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
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 42,
    fontWeight: "200",
    letterSpacing: 8,
    textAlign: "center",
    marginBottom: Spacing["2xl"],
    lineHeight: 56,
  },
  input: {
    fontSize: 20,
    fontWeight: "300",
    paddingVertical: Spacing.lg,
    width: "100%",
  },
  error: {
    fontSize: 14,
    marginTop: Spacing.lg,
    textAlign: "center",
  },
  debugUrl: {
    fontSize: 10,
    marginTop: Spacing.xs,
    textAlign: "center",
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
  footer: {
    paddingBottom: Spacing.xl,
  },
  link: {
    alignItems: "center",
  },
  linkText: {
    fontSize: 14,
    lineHeight: 20,
  },
  registerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing.lg,
  },
});
