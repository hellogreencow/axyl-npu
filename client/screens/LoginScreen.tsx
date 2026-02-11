import React, { useState, useRef, useCallback } from "react";
import { View, StyleSheet, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import "react-native-get-random-values";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing } from "@/constants/theme";
import { getApiUrl, apiRequest } from "@/lib/query-client";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "Login">;
};

export default function LoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const { login, appleLogin, walletLoginDirect } = useAuth();
  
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

    const result = await login(username.trim(), password.trim());
    
    setIsLoading(false);
    
    if (!result.success) {
      setError(result.error || "login failed");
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

  const walletSessionRef = useRef<string | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkWalletSession = useCallback(async (sid: string) => {
    try {
      const apiUrl = getApiUrl();
      const res = await fetch(`${apiUrl}/api/auth/wallet-session/${sid}`);
      const result = await res.json();
      if (result.found && result.data?.user) {
        walletSessionRef.current = null;
        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const loginResult = await walletLoginDirect(result.data);
        if (!loginResult.success) {
          setError(loginResult.error || "wallet sign in failed");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
        setIsLoading(false);
      }
    } catch (e) {
      console.error("Session check error:", e);
    }
  }, [walletLoginDirect]);

  const handleMetaMaskLogin = async () => {
    setIsLoading(true);
    setError("");

    try {
      const sessionId = crypto.randomUUID();
      walletSessionRef.current = sessionId;
      const redirectUrl = Linking.createURL("metamask-auth");
      const apiUrl = getApiUrl();
      const authUrl = `${apiUrl}/auth/metamask?redirect=${encodeURIComponent(redirectUrl)}&scheme=axyl&sessionId=${sessionId}`;

      if (Platform.OS !== "web") {
        const linkSub = Linking.addEventListener("url", async (event) => {
          linkSub.remove();
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          const parsed = Linking.parse(event.url);
          const authData = parsed.queryParams?.metamask_auth || parsed.queryParams?.data;
          if (authData && typeof authData === "string") {
            try {
              const decoded = JSON.parse(decodeURIComponent(authData));
              if (decoded.user) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                const loginResult = await walletLoginDirect(decoded);
                if (!loginResult.success) {
                  setError(loginResult.error || "wallet sign in failed");
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                }
              } else {
                setError("wallet connection failed");
              }
            } catch {
              setError("wallet connection failed");
            }
          }
          walletSessionRef.current = null;
          setIsLoading(false);
        });

        const appStateSub = AppState.addEventListener("change", (nextState) => {
          if (nextState === "active" && walletSessionRef.current) {
            checkWalletSession(walletSessionRef.current);
            if (!pollingRef.current) {
              pollingRef.current = setInterval(() => {
                if (walletSessionRef.current) {
                  checkWalletSession(walletSessionRef.current);
                } else {
                  if (pollingRef.current) clearInterval(pollingRef.current);
                  pollingRef.current = null;
                }
              }, 2000);
            }
            setTimeout(() => {
              appStateSub.remove();
              if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
              }
              if (walletSessionRef.current) {
                walletSessionRef.current = null;
                setIsLoading(false);
              }
            }, 120000);
          }
        });

        const metamaskUrl = `https://metamask.app.link/dapp/${authUrl.replace(/^https?:\/\//, '')}`;
        await Linking.openURL(metamaskUrl);
      } else {
        const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);

        if (result.type === "success" && result.url) {
          const parsed = Linking.parse(result.url);
          const authData = parsed.queryParams?.metamask_auth || parsed.queryParams?.data;

          if (authData && typeof authData === "string") {
            const decoded = JSON.parse(decodeURIComponent(authData));
            if (decoded.user) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              const loginResult = await walletLoginDirect(decoded);
              if (!loginResult.success) {
                setError(loginResult.error || "wallet sign in failed");
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              }
            } else {
              setError("wallet connection failed");
            }
          } else {
            setError("no wallet data received");
          }
        } else if (result.type === "cancel") {
          setError("");
        }
        setIsLoading(false);
      }
    } catch (err) {
      console.error("MetaMask auth error:", err);
      setError("wallet connection failed");
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.xl }]}>
        <View style={styles.center}>
          <ThemedText style={[styles.title, { color: theme.text }]}>Axyl</ThemedText>
          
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
            testID="input-username"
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
            testID="input-password"
          />

          {error ? (
            <ThemedText style={[styles.error, { color: theme.destructive }]}>{error}</ThemedText>
          ) : null}

          <Pressable
            style={styles.button}
            onPress={handleLogin}
            disabled={isLoading}
            testID="button-login"
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={theme.text} />
            ) : (
              <ThemedText style={[styles.buttonText, { color: theme.text }]}>enter</ThemedText>
            )}
          </Pressable>

          <View style={styles.altLoginSection}>
            <ThemedText style={[styles.dividerText, { color: theme.textTertiary }]}>or</ThemedText>

            {Platform.OS === "ios" ? (
              <Pressable
                style={styles.appleButton}
                onPress={handleAppleLogin}
              >
                <ThemedText style={[styles.appleText, { color: theme.text }]}>sign in with apple</ThemedText>
              </Pressable>
            ) : null}

            <Pressable
              style={styles.metamaskButton}
              onPress={handleMetaMaskLogin}
              disabled={isLoading}
              testID="button-metamask"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#F6851B" />
              ) : (
                <ThemedText style={[styles.metamaskText, { color: "#F6851B" }]}>sign in with metamask</ThemedText>
              )}
            </Pressable>
          </View>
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
    marginBottom: Spacing.lg,
  },
  appleButton: {
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  appleText: {
    fontSize: 16,
    fontWeight: "500",
  },
  metamaskButton: {
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  metamaskText: {
    fontSize: 16,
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
