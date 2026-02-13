import React, { useState, useEffect } from "react";
import { StyleSheet, View, Pressable, Platform } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as LocalAuthentication from "expo-local-authentication";
import { Feather } from "@expo/vector-icons";
import { StripeProvider } from "@/lib/stripe";
import {
  useFonts,
  Manrope_300Light,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";

SplashScreen.preventAutoHideAsync();

import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { queryClient, asyncStoragePersister, getApiUrl } from "@/lib/query-client";

import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import RootStackNavigator from "@/navigation/RootStackNavigator";
import AuthStackNavigator from "@/navigation/AuthStackNavigator";
import OnboardingScreen from "@/screens/OnboardingScreen";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemedText } from "@/components/ThemedText";
import { Spacing } from "@/constants/theme";

function AuthGate({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const authenticate = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      
      if (!hasHardware || !isEnrolled) {
        setIsAuthenticated(true);
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "unlock chat",
        fallbackLabel: "use passcode",
        disableDeviceFallback: false,
      });

      if (result.success) {
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error("Auth error:", error);
      setIsAuthenticated(true);
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    authenticate();
  }, []);

  if (isChecking) {
    return (
      <View style={[styles.lockScreen, { backgroundColor: theme.backgroundRoot }]} />
    );
  }

  if (!isAuthenticated) {
    return (
      <View style={[styles.lockScreen, { backgroundColor: theme.backgroundRoot, paddingTop: insets.top }]}>
        <View style={styles.lockContent}>
          <Feather name="lock" size={48} color={theme.textSecondary} />
          <ThemedText style={[styles.lockText, { color: theme.textSecondary }]}>
            locked
          </ThemedText>
          <Pressable onPress={authenticate} style={styles.unlockButton}>
            <ThemedText style={{ color: theme.primaryAccent }}>
              unlock
            </ThemedText>
          </Pressable>
        </View>
      </View>
    );
  }

  return <>{children}</>;
}

function AppNavigator() {
  const { user, isLoading, isOnboarded } = useAuth();
  const { theme } = useTheme();

  if (isLoading) {
    return <View style={[styles.lockScreen, { backgroundColor: theme.backgroundRoot }]} />;
  }

  if (!isOnboarded) {
    return <OnboardingScreen />;
  }

  return (
    <NavigationContainer>
      {user ? <RootStackNavigator /> : <AuthStackNavigator />}
    </NavigationContainer>
  );
}

function MaybeStripeProvider({ stripeKey, children }: { stripeKey: string | null, children: React.ReactElement }) {
  if (stripeKey) {
    return <StripeProvider publishableKey={stripeKey}>{children}</StripeProvider>;
  }
  return children;
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_300Light,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  const [stripeKey, setStripeKey] = useState<string | null>(null);

  useEffect(() => {
    fetch(new URL('/api/stripe/publishable-key', getApiUrl()).toString())
      .then(r => r.json())
      .then(d => setStripeKey(d.publishableKey))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ErrorBoundary>
      <PersistQueryClientProvider client={queryClient} persistOptions={{ persister: asyncStoragePersister, maxAge: 1000 * 60 * 60 * 24 }}>
        <MaybeStripeProvider stripeKey={stripeKey}>
          <ThemeProvider>
            <AuthProvider>
              <SafeAreaProvider>
                <GestureHandlerRootView style={styles.root}>
                  <KeyboardProvider>
                    <AuthGate>
                      <AppNavigator />
                    </AuthGate>
                    <StatusBar style="auto" />
                  </KeyboardProvider>
                </GestureHandlerRootView>
              </SafeAreaProvider>
            </AuthProvider>
          </ThemeProvider>
        </MaybeStripeProvider>
      </PersistQueryClientProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  lockScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  lockContent: {
    alignItems: "center",
    gap: Spacing.md,
  },
  lockText: {
    fontSize: 18,
    marginTop: Spacing.sm,
  },
  unlockButton: {
    marginTop: Spacing.xl,
    padding: Spacing.md,
  },
});
