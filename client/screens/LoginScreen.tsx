import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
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
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError("enter username and password");
      return;
    }

    setIsLoading(true);
    setError("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const result = await login(username.trim(), password);
    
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
      <View style={[styles.content, { paddingTop: insets.top + 80, paddingBottom: insets.bottom + Spacing.xl }]}>
        <ThemedText style={[styles.title, { color: theme.text }]}>axyl</ThemedText>
        
        <View style={styles.form}>
          <ThemedText style={[styles.label, { color: theme.textTertiary }]}>username</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, borderBottomColor: theme.border }]}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
          />

          <ThemedText style={[styles.label, { color: theme.textTertiary, marginTop: Spacing.xl }]}>password</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, borderBottomColor: theme.border }]}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor={theme.textTertiary}
            editable={!isLoading}
          />

          {error ? (
            <ThemedText style={[styles.error, { color: theme.destructive }]}>{error}</ThemedText>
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
  title: {
    fontSize: 48,
    fontWeight: "200",
    letterSpacing: 8,
    textAlign: "center",
    marginBottom: 60,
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
  error: {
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
  registerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing.xxl,
  },
});
