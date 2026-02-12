import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useColorScheme } from "react-native";

export type ThemeMode = "system" | "light" | "dark";
export type AccentColor = "green" | "blue" | "purple" | "orange" | "pink" | "red" | "teal" | "yellow";

const ACCENT_COLORS: Record<AccentColor, string> = {
  green: "#10A37F",
  blue: "#3B82F6",
  purple: "#8B5CF6",
  orange: "#F97316",
  pink: "#EC4899",
  red: "#EF4444",
  teal: "#14B8A6",
  yellow: "#EAB308",
};

export type ThemePreset = "default" | "midnight" | "oled" | "cream" | "ocean" | "forest" | "watchfuleye";

interface ThemeColors {
  text: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  buttonText: string;
  tabIconDefault: string;
  tabIconSelected: string;
  link: string;
  primaryAccent: string;
  backgroundRoot: string;
  backgroundDefault: string;
  backgroundPrimary: string;
  backgroundSecondary: string;
  backgroundTertiary: string;
  border: string;
  divider: string;
  localIndicator: string;
  cloudIndicator: string;
  destructive: string;
  userBubble: string;
  assistantBubble: string;
  inputBackground: string;
  infoBackground: string;
  infoText: string;
}

const THEME_PRESETS: Record<ThemePreset, { light: ThemeColors; dark: ThemeColors }> = {
  default: {
    light: {
      text: "#0D0D0D",
      textPrimary: "#0D0D0D",
      textSecondary: "#666666",
      textTertiary: "#999999",
      buttonText: "#FFFFFF",
      tabIconDefault: "#666666",
      tabIconSelected: "#0D0D0D",
      link: "#10A37F",
      primaryAccent: "#10A37F",
      backgroundRoot: "#FFFFFF",
      backgroundDefault: "#F7F7F8",
      backgroundPrimary: "#FFFFFF",
      backgroundSecondary: "#ECECEC",
      backgroundTertiary: "#E3E3E3",
      border: "#E5E5E5",
      divider: "#EBEBEB",
      localIndicator: "#10A37F",
      cloudIndicator: "#10A37F",
      destructive: "#EF4444",
      userBubble: "#F7F7F8",
      assistantBubble: "#FFFFFF",
      inputBackground: "#FFFFFF",
      infoBackground: "#F0FDF4",
      infoText: "#166534",
    },
    dark: {
      text: "#ECECEC",
      textPrimary: "#ECECEC",
      textSecondary: "#8E8E8E",
      textTertiary: "#8A8A8A",
      buttonText: "#FFFFFF",
      tabIconDefault: "#8E8E8E",
      tabIconSelected: "#ECECEC",
      link: "#10A37F",
      primaryAccent: "#10A37F",
      backgroundRoot: "#212121",
      backgroundDefault: "#2F2F2F",
      backgroundPrimary: "#2F2F2F",
      backgroundSecondary: "#3D3D3D",
      backgroundTertiary: "#4A4A4A",
      border: "#3D3D3D",
      divider: "#3D3D3D",
      localIndicator: "#10A37F",
      cloudIndicator: "#10A37F",
      destructive: "#EF4444",
      userBubble: "#2F2F2F",
      assistantBubble: "#212121",
      inputBackground: "#2F2F2F",
      infoBackground: "#1A3D2E",
      infoText: "#6EE7B7",
    },
  },
  midnight: {
    light: {
      text: "#1E293B",
      textPrimary: "#1E293B",
      textSecondary: "#64748B",
      textTertiary: "#94A3B8",
      buttonText: "#FFFFFF",
      tabIconDefault: "#64748B",
      tabIconSelected: "#1E293B",
      link: "#6366F1",
      primaryAccent: "#6366F1",
      backgroundRoot: "#F8FAFC",
      backgroundDefault: "#F1F5F9",
      backgroundPrimary: "#F8FAFC",
      backgroundSecondary: "#E2E8F0",
      backgroundTertiary: "#CBD5E1",
      border: "#E2E8F0",
      divider: "#E2E8F0",
      localIndicator: "#6366F1",
      cloudIndicator: "#6366F1",
      destructive: "#EF4444",
      userBubble: "#E2E8F0",
      assistantBubble: "#F8FAFC",
      inputBackground: "#F8FAFC",
      infoBackground: "#EEF2FF",
      infoText: "#4338CA",
    },
    dark: {
      text: "#E2E8F0",
      textPrimary: "#E2E8F0",
      textSecondary: "#94A3B8",
      textTertiary: "#8494A7",
      buttonText: "#FFFFFF",
      tabIconDefault: "#94A3B8",
      tabIconSelected: "#E2E8F0",
      link: "#818CF8",
      primaryAccent: "#818CF8",
      backgroundRoot: "#0F172A",
      backgroundDefault: "#1E293B",
      backgroundPrimary: "#1E293B",
      backgroundSecondary: "#334155",
      backgroundTertiary: "#475569",
      border: "#334155",
      divider: "#334155",
      localIndicator: "#818CF8",
      cloudIndicator: "#818CF8",
      destructive: "#EF4444",
      userBubble: "#1E293B",
      assistantBubble: "#0F172A",
      inputBackground: "#1E293B",
      infoBackground: "#1E1B4B",
      infoText: "#A5B4FC",
    },
  },
  oled: {
    light: {
      text: "#0D0D0D",
      textPrimary: "#0D0D0D",
      textSecondary: "#666666",
      textTertiary: "#999999",
      buttonText: "#FFFFFF",
      tabIconDefault: "#666666",
      tabIconSelected: "#0D0D0D",
      link: "#10A37F",
      primaryAccent: "#10A37F",
      backgroundRoot: "#FFFFFF",
      backgroundDefault: "#F7F7F8",
      backgroundPrimary: "#FFFFFF",
      backgroundSecondary: "#ECECEC",
      backgroundTertiary: "#E3E3E3",
      border: "#E5E5E5",
      divider: "#EBEBEB",
      localIndicator: "#10A37F",
      cloudIndicator: "#10A37F",
      destructive: "#EF4444",
      userBubble: "#F7F7F8",
      assistantBubble: "#FFFFFF",
      inputBackground: "#FFFFFF",
      infoBackground: "#F0FDF4",
      infoText: "#166534",
    },
    dark: {
      text: "#FFFFFF",
      textPrimary: "#FFFFFF",
      textSecondary: "#A0A0A0",
      textTertiary: "#808080",
      buttonText: "#FFFFFF",
      tabIconDefault: "#A0A0A0",
      tabIconSelected: "#FFFFFF",
      link: "#10A37F",
      primaryAccent: "#10A37F",
      backgroundRoot: "#000000",
      backgroundDefault: "#0A0A0A",
      backgroundPrimary: "#0A0A0A",
      backgroundSecondary: "#1A1A1A",
      backgroundTertiary: "#2A2A2A",
      border: "#1A1A1A",
      divider: "#1A1A1A",
      localIndicator: "#10A37F",
      cloudIndicator: "#10A37F",
      destructive: "#EF4444",
      userBubble: "#1A1A1A",
      assistantBubble: "#000000",
      inputBackground: "#1A1A1A",
      infoBackground: "#0A2A1A",
      infoText: "#6EE7B7",
    },
  },
  cream: {
    light: {
      text: "#44403C",
      textPrimary: "#44403C",
      textSecondary: "#78716C",
      textTertiary: "#A8A29E",
      buttonText: "#FFFFFF",
      tabIconDefault: "#78716C",
      tabIconSelected: "#44403C",
      link: "#D97706",
      primaryAccent: "#D97706",
      backgroundRoot: "#FEFDFB",
      backgroundDefault: "#FBF8F3",
      backgroundPrimary: "#FEFDFB",
      backgroundSecondary: "#F5F0E8",
      backgroundTertiary: "#E7E0D5",
      border: "#E7E0D5",
      divider: "#E7E0D5",
      localIndicator: "#D97706",
      cloudIndicator: "#D97706",
      destructive: "#DC2626",
      userBubble: "#F5F0E8",
      assistantBubble: "#FEFDFB",
      inputBackground: "#FEFDFB",
      infoBackground: "#FEF3C7",
      infoText: "#92400E",
    },
    dark: {
      text: "#F5F5F4",
      textPrimary: "#F5F5F4",
      textSecondary: "#A8A29E",
      textTertiary: "#9A938E",
      buttonText: "#FFFFFF",
      tabIconDefault: "#A8A29E",
      tabIconSelected: "#F5F5F4",
      link: "#FBBF24",
      primaryAccent: "#FBBF24",
      backgroundRoot: "#1C1917",
      backgroundDefault: "#292524",
      backgroundPrimary: "#292524",
      backgroundSecondary: "#44403C",
      backgroundTertiary: "#57534E",
      border: "#44403C",
      divider: "#44403C",
      localIndicator: "#FBBF24",
      cloudIndicator: "#FBBF24",
      destructive: "#EF4444",
      userBubble: "#292524",
      assistantBubble: "#1C1917",
      inputBackground: "#292524",
      infoBackground: "#451A03",
      infoText: "#FDE68A",
    },
  },
  ocean: {
    light: {
      text: "#0C4A6E",
      textPrimary: "#0C4A6E",
      textSecondary: "#0369A1",
      textTertiary: "#6B8FA3",
      buttonText: "#FFFFFF",
      tabIconDefault: "#0369A1",
      tabIconSelected: "#0C4A6E",
      link: "#0EA5E9",
      primaryAccent: "#0EA5E9",
      backgroundRoot: "#F0F9FF",
      backgroundDefault: "#E0F2FE",
      backgroundPrimary: "#F0F9FF",
      backgroundSecondary: "#BAE6FD",
      backgroundTertiary: "#7DD3FC",
      border: "#BAE6FD",
      divider: "#BAE6FD",
      localIndicator: "#0EA5E9",
      cloudIndicator: "#0EA5E9",
      destructive: "#DC2626",
      userBubble: "#BAE6FD",
      assistantBubble: "#F0F9FF",
      inputBackground: "#F0F9FF",
      infoBackground: "#ECFEFF",
      infoText: "#0891B2",
    },
    dark: {
      text: "#E0F2FE",
      textPrimary: "#E0F2FE",
      textSecondary: "#7DD3FC",
      textTertiary: "#7FADC4",
      buttonText: "#FFFFFF",
      tabIconDefault: "#7DD3FC",
      tabIconSelected: "#E0F2FE",
      link: "#38BDF8",
      primaryAccent: "#38BDF8",
      backgroundRoot: "#082F49",
      backgroundDefault: "#0C4A6E",
      backgroundPrimary: "#0C4A6E",
      backgroundSecondary: "#075985",
      backgroundTertiary: "#0369A1",
      border: "#075985",
      divider: "#075985",
      localIndicator: "#38BDF8",
      cloudIndicator: "#38BDF8",
      destructive: "#EF4444",
      userBubble: "#0C4A6E",
      assistantBubble: "#082F49",
      inputBackground: "#0C4A6E",
      infoBackground: "#164E63",
      infoText: "#67E8F9",
    },
  },
  forest: {
    light: {
      text: "#14532D",
      textPrimary: "#14532D",
      textSecondary: "#166534",
      textTertiary: "#6B8F78",
      buttonText: "#FFFFFF",
      tabIconDefault: "#166534",
      tabIconSelected: "#14532D",
      link: "#22C55E",
      primaryAccent: "#22C55E",
      backgroundRoot: "#F0FDF4",
      backgroundDefault: "#DCFCE7",
      backgroundPrimary: "#F0FDF4",
      backgroundSecondary: "#BBF7D0",
      backgroundTertiary: "#86EFAC",
      border: "#BBF7D0",
      divider: "#BBF7D0",
      localIndicator: "#22C55E",
      cloudIndicator: "#22C55E",
      destructive: "#DC2626",
      userBubble: "#BBF7D0",
      assistantBubble: "#F0FDF4",
      inputBackground: "#F0FDF4",
      infoBackground: "#ECFDF5",
      infoText: "#059669",
    },
    dark: {
      text: "#DCFCE7",
      textPrimary: "#DCFCE7",
      textSecondary: "#86EFAC",
      textTertiary: "#7EB893",
      buttonText: "#FFFFFF",
      tabIconDefault: "#86EFAC",
      tabIconSelected: "#DCFCE7",
      link: "#4ADE80",
      primaryAccent: "#4ADE80",
      backgroundRoot: "#052E16",
      backgroundDefault: "#14532D",
      backgroundPrimary: "#14532D",
      backgroundSecondary: "#166534",
      backgroundTertiary: "#15803D",
      border: "#166534",
      divider: "#166534",
      localIndicator: "#4ADE80",
      cloudIndicator: "#4ADE80",
      destructive: "#EF4444",
      userBubble: "#14532D",
      assistantBubble: "#052E16",
      inputBackground: "#14532D",
      infoBackground: "#064E3B",
      infoText: "#6EE7B7",
    },
  },
  watchfuleye: {
    light: {
      text: "#1A1A1A",
      textPrimary: "#1A1A1A",
      textSecondary: "#4A4A4A",
      textTertiary: "#7A7A7A",
      buttonText: "#FFFFFF",
      tabIconDefault: "#4A4A4A",
      tabIconSelected: "#1A1A1A",
      link: "#10A37F",
      primaryAccent: "#10A37F",
      backgroundRoot: "#F5F5F5",
      backgroundDefault: "#ECECEC",
      backgroundPrimary: "#F5F5F5",
      backgroundSecondary: "#E0E0E0",
      backgroundTertiary: "#D0D0D0",
      border: "#D0D0D0",
      divider: "#D0D0D0",
      localIndicator: "#10A37F",
      cloudIndicator: "#10A37F",
      destructive: "#EF4444",
      userBubble: "#E0E0E0",
      assistantBubble: "#F5F5F5",
      inputBackground: "#F5F5F5",
      infoBackground: "#E8F5E9",
      infoText: "#2E7D32",
    },
    dark: {
      text: "#E8E8E8",
      textPrimary: "#E8E8E8",
      textSecondary: "#A0A0A0",
      textTertiary: "#808080",
      buttonText: "#FFFFFF",
      tabIconDefault: "#A0A0A0",
      tabIconSelected: "#E8E8E8",
      link: "#10A37F",
      primaryAccent: "#10A37F",
      backgroundRoot: "#0A0A0A",
      backgroundDefault: "#121212",
      backgroundPrimary: "#121212",
      backgroundSecondary: "#1E1E1E",
      backgroundTertiary: "#2A2A2A",
      border: "#2A2A2A",
      divider: "#2A2A2A",
      localIndicator: "#10A37F",
      cloudIndicator: "#10A37F",
      destructive: "#EF4444",
      userBubble: "#1E1E1E",
      assistantBubble: "#0A0A0A",
      inputBackground: "#1E1E1E",
      infoBackground: "#1A3D2E",
      infoText: "#6EE7B7",
    },
  },
};

interface ThemeSettings {
  mode: ThemeMode;
  preset: ThemePreset;
  accentColor: AccentColor;
  customAccent?: string;
  customText?: string;
  customTextSecondary?: string;
  customTextTertiary?: string;
  customBorder?: string;
  customInputBackground?: string;
  customUserBubble?: string;
  customAssistantBubble?: string;
  backgroundImage?: string;
  backgroundBlur?: number;
  logoColor?: "white" | "black";
  customBackground?: string;
  liquidGlassEnabled?: boolean;
  customSystemPrompt?: string;
}

interface ThemeContextValue {
  settings: ThemeSettings;
  theme: ThemeColors;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  setPreset: (preset: ThemePreset) => void;
  setAccentColor: (color: AccentColor) => void;
  setCustomAccent: (color: string | undefined) => void;
  setCustomText: (color: string | undefined) => void;
  setCustomTextSecondary: (color: string | undefined) => void;
  setCustomTextTertiary: (color: string | undefined) => void;
  setCustomBorder: (color: string | undefined) => void;
  setCustomInputBackground: (color: string | undefined) => void;
  setCustomUserBubble: (color: string | undefined) => void;
  setCustomAssistantBubble: (color: string | undefined) => void;
  setBackgroundImage: (uri: string | undefined) => void;
  setBackgroundBlur: (blur: number) => void;
  setLogoColor: (color: "white" | "black") => void;
  setCustomBackground: (color: string | undefined) => void;
  setLiquidGlassEnabled: (enabled: boolean) => void;
  setCustomSystemPrompt: (prompt: string | undefined) => void;
  resetAllCustomColors: () => void;
  accentColors: typeof ACCENT_COLORS;
  presets: ThemePreset[];
}

const STORAGE_KEY = "theme_settings";

const defaultSettings: ThemeSettings = {
  mode: "light",
  preset: "default",
  accentColor: "green",
  liquidGlassEnabled: true,
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [settings, setSettings] = useState<ThemeSettings>(defaultSettings);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored) {
        try {
          setSettings(JSON.parse(stored));
        } catch (e) {
          console.error("Failed to parse theme settings:", e);
        }
      }
      setIsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (isLoaded) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  }, [settings, isLoaded]);

  const isDark =
    settings.mode === "dark" ||
    (settings.mode === "system" && systemColorScheme === "dark");

  const baseTheme = THEME_PRESETS[settings.preset][isDark ? "dark" : "light"];
  const accent = settings.customAccent || ACCENT_COLORS[settings.accentColor];

  const theme: ThemeColors = useMemo(() => ({
    ...baseTheme,
    primaryAccent: accent,
    link: accent,
    localIndicator: accent,
    cloudIndicator: accent,
    ...(settings.customText ? { text: settings.customText, textPrimary: settings.customText } : {}),
    ...(settings.customTextSecondary ? { textSecondary: settings.customTextSecondary, tabIconDefault: settings.customTextSecondary } : {}),
    ...(settings.customTextTertiary ? { textTertiary: settings.customTextTertiary } : {}),
    ...(settings.customBorder ? { border: settings.customBorder, divider: settings.customBorder } : {}),
    ...(settings.customInputBackground ? { inputBackground: settings.customInputBackground } : {}),
    ...(settings.customUserBubble ? { userBubble: settings.customUserBubble } : {}),
    ...(settings.customAssistantBubble ? { assistantBubble: settings.customAssistantBubble } : {}),
    ...(settings.customBackground ? {
      backgroundRoot: settings.customBackground,
      backgroundDefault: settings.customBackground,
      backgroundPrimary: settings.customBackground,
    } : {}),
  }), [baseTheme, accent, settings.customText, settings.customTextSecondary, settings.customTextTertiary, settings.customBorder, settings.customInputBackground, settings.customUserBubble, settings.customAssistantBubble, settings.customBackground]);

  const setMode = useCallback((mode: ThemeMode) => setSettings((s) => ({ ...s, mode })), []);
  const setPreset = useCallback((preset: ThemePreset) =>
    setSettings((s) => ({
      ...s,
      preset,
      customAccent: undefined,
      customText: undefined,
      customTextSecondary: undefined,
      customTextTertiary: undefined,
      customBorder: undefined,
      customInputBackground: undefined,
      customUserBubble: undefined,
      customAssistantBubble: undefined,
      customBackground: undefined,
    })), []);
  const setAccentColor = useCallback((accentColor: AccentColor) =>
    setSettings((s) => ({ ...s, accentColor, customAccent: undefined })), []);
  const setCustomAccent = useCallback((customAccent: string | undefined) =>
    setSettings((s) => ({ ...s, customAccent })), []);
  const setCustomText = useCallback((customText: string | undefined) =>
    setSettings((s) => ({ ...s, customText })), []);
  const setCustomTextSecondary = useCallback((customTextSecondary: string | undefined) =>
    setSettings((s) => ({ ...s, customTextSecondary })), []);
  const setCustomTextTertiary = useCallback((customTextTertiary: string | undefined) =>
    setSettings((s) => ({ ...s, customTextTertiary })), []);
  const setCustomBorder = useCallback((customBorder: string | undefined) =>
    setSettings((s) => ({ ...s, customBorder })), []);
  const setCustomInputBackground = useCallback((customInputBackground: string | undefined) =>
    setSettings((s) => ({ ...s, customInputBackground })), []);
  const setCustomUserBubble = useCallback((customUserBubble: string | undefined) =>
    setSettings((s) => ({ ...s, customUserBubble })), []);
  const setCustomAssistantBubble = useCallback((customAssistantBubble: string | undefined) =>
    setSettings((s) => ({ ...s, customAssistantBubble })), []);
  const setBackgroundImage = useCallback((backgroundImage: string | undefined) =>
    setSettings((s) => ({ ...s, backgroundImage })), []);
  const setBackgroundBlur = useCallback((backgroundBlur: number) =>
    setSettings((s) => ({ ...s, backgroundBlur })), []);
  const setLogoColor = useCallback((logoColor: "white" | "black") =>
    setSettings((s) => ({ ...s, logoColor })), []);
  const setCustomBackground = useCallback((customBackground: string | undefined) =>
    setSettings((s) => ({ ...s, customBackground })), []);
  const setLiquidGlassEnabled = useCallback((liquidGlassEnabled: boolean) =>
    setSettings((s) => ({ ...s, liquidGlassEnabled })), []);
  const resetAllCustomColors = useCallback(() =>
    setSettings((s) => ({
      ...s,
      customAccent: undefined,
      customText: undefined,
      customTextSecondary: undefined,
      customTextTertiary: undefined,
      customBorder: undefined,
      customInputBackground: undefined,
      customUserBubble: undefined,
      customAssistantBubble: undefined,
      customBackground: undefined,
    })), []);

  const setCustomSystemPrompt = useCallback((customSystemPrompt: string | undefined) =>
    setSettings((s) => ({ ...s, customSystemPrompt })), []);

  const presets = useMemo(() => Object.keys(THEME_PRESETS) as ThemePreset[], []);

  const value = useMemo(() => ({
    settings,
    theme,
    isDark,
    setMode,
    setPreset,
    setAccentColor,
    setCustomAccent,
    setCustomText,
    setCustomTextSecondary,
    setCustomTextTertiary,
    setCustomBorder,
    setCustomInputBackground,
    setCustomUserBubble,
    setCustomAssistantBubble,
    setBackgroundImage,
    setBackgroundBlur,
    setLogoColor,
    setCustomBackground,
    setLiquidGlassEnabled,
    setCustomSystemPrompt,
    resetAllCustomColors,
    accentColors: ACCENT_COLORS,
    presets,
  }), [settings, theme, isDark, setMode, setPreset, setAccentColor, setCustomAccent, setCustomText, setCustomTextSecondary, setCustomTextTertiary, setCustomBorder, setCustomInputBackground, setCustomUserBubble, setCustomAssistantBubble, setBackgroundImage, setBackgroundBlur, setLogoColor, setCustomBackground, setLiquidGlassEnabled, setCustomSystemPrompt, resetAllCustomColors, presets]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useThemeContext must be used within a ThemeProvider");
  }
  return context;
}
