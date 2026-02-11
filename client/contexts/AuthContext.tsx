import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "@/lib/query-client";

interface User {
  id: string;
  username: string;
  email?: string;
  isAdmin?: boolean;
}

interface UserCredits {
  credits: string;
  subscriptionTier: string;
  subscriptionExpiresAt?: string;
}

interface AuthContextType {
  user: User | null;
  credits: UserCredits | null;
  isLoading: boolean;
  isOnboarded: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (username: string, email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  appleLogin: (params: { identityToken: string; fullName?: { givenName?: string; familyName?: string } | null; email?: string | null }) => Promise<{ success: boolean; error?: string }>;
  walletLogin: (walletAddress: string) => Promise<{ success: boolean; error?: string }>;
  walletLoginDirect: (userData: { user: User; walletAddress: string }) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshCredits: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = "@axyl_auth";
const ONBOARDING_KEY = "@axyl_onboarded";
const CREDITS_CACHE_KEY = "@axyl_credits";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [credits, setCredits] = useState<UserCredits | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOnboarded, setIsOnboarded] = useState(false);

  useEffect(() => {
    loadStoredAuth();
  }, []);

  const loadStoredAuth = async () => {
    try {
      const [authData, onboardedData, cachedCredits] = await Promise.all([
        AsyncStorage.getItem(AUTH_STORAGE_KEY),
        AsyncStorage.getItem(ONBOARDING_KEY),
        AsyncStorage.getItem(CREDITS_CACHE_KEY),
      ]);
      
      if (authData) {
        const parsed = JSON.parse(authData);
        setUser(parsed.user);
        if (cachedCredits) {
          try {
            setCredits(JSON.parse(cachedCredits));
          } catch {}
        }
        refreshCreditsForUser(parsed.user.id).catch(() => {});
      }
      
      setIsOnboarded(onboardedData === "true");
    } catch (error) {
      console.error("Failed to load auth:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshCreditsForUser = async (userId: string) => {
    try {
      const response = await fetch(new URL(`/api/user/${userId}/credits`, getApiUrl()).toString());
      if (response.ok) {
        const data = await response.json();
        setCredits(data);
        AsyncStorage.setItem(CREDITS_CACHE_KEY, JSON.stringify(data)).catch(() => {});
      }
    } catch (error) {
      console.error("Failed to refresh credits:", error);
    }
  };

  const refreshCredits = async () => {
    if (user) {
      await refreshCreditsForUser(user.id);
    }
  };

  const login = async (username: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const apiUrl = getApiUrl();
      const loginUrl = new URL("/api/auth/login", apiUrl).toString();
      console.log("Login request to:", loginUrl);
      
      const response = await fetch(loginUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.toLowerCase(), password }),
      });

      const data = await response.json();
      console.log("Login response:", response.status, data);

      if (!response.ok) {
        return { success: false, error: data.error || "Login failed" };
      }

      setUser(data.user);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: data.user }));
      await refreshCreditsForUser(data.user.id);
      
      return { success: true };
    } catch (error) {
      console.error("Login error:", error);
      return { success: false, error: "Connection failed - check network" };
    }
  };

  const register = async (username: string, email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch(new URL("/api/auth/register", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || "Registration failed" };
      }

      setUser(data.user);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: data.user }));
      await refreshCreditsForUser(data.user.id);
      
      return { success: true };
    } catch (error) {
      return { success: false, error: "Connection failed" };
    }
  };

  const appleLogin = async (params: { identityToken: string; fullName?: { givenName?: string; familyName?: string } | null; email?: string | null }): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch(new URL("/api/auth/apple", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identityToken: params.identityToken,
          fullName: params.fullName,
          email: params.email,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || "apple sign in failed" };
      }

      setUser(data.user);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: data.user }));
      await refreshCreditsForUser(data.user.id);

      return { success: true };
    } catch (error) {
      console.error("Apple login error:", error);
      return { success: false, error: "connection failed" };
    }
  };

  const walletLogin = async (walletAddress: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch(new URL("/api/auth/wallet", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress }),
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || "wallet sign in failed" };
      }

      setUser(data.user);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: data.user }));
      await refreshCreditsForUser(data.user.id);

      return { success: true };
    } catch (error) {
      console.error("Wallet login error:", error);
      return { success: false, error: "connection failed" };
    }
  };

  const walletLoginDirect = async (userData: { user: User; walletAddress: string }): Promise<{ success: boolean; error?: string }> => {
    try {
      setUser(userData.user);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: userData.user }));
      await refreshCreditsForUser(userData.user.id);
      return { success: true };
    } catch (error) {
      console.error("Wallet login direct error:", error);
      return { success: false, error: "failed to save login" };
    }
  };

  const logout = async () => {
    setUser(null);
    setCredits(null);
    await Promise.all([
      AsyncStorage.removeItem(AUTH_STORAGE_KEY),
      AsyncStorage.removeItem(CREDITS_CACHE_KEY),
    ]);
  };

  const completeOnboarding = async () => {
    setIsOnboarded(true);
    await AsyncStorage.setItem(ONBOARDING_KEY, "true");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        credits,
        isLoading,
        isOnboarded,
        login,
        register,
        appleLogin,
        walletLogin,
        walletLoginDirect,
        logout,
        refreshCredits,
        completeOnboarding,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
