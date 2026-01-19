import { Platform } from "react-native";

const tintColorLight = "#0099CC";
const tintColorDark = "#00D9FF";

export const Colors = {
  light: {
    text: "#1A1F2E",
    textPrimary: "#1A1F2E",
    textSecondary: "#6B7280",
    textTertiary: "#9CA3AF",
    buttonText: "#FFFFFF",
    tabIconDefault: "#6B7280",
    tabIconSelected: tintColorLight,
    link: "#0099CC",
    primaryAccent: "#0099CC",
    backgroundRoot: "#FFFFFF",
    backgroundDefault: "#F5F7FA",
    backgroundPrimary: "#FFFFFF",
    backgroundSecondary: "#E8EBF0",
    backgroundTertiary: "#D9DEE5",
    border: "#E2E8F0",
    divider: "#E2E8F0",
    localIndicator: "#00CC6A",
    cloudIndicator: "#00D9FF",
    destructive: "#FF5C5C",
    userBubble: "#0099CC",
    assistantBubble: "#F5F7FA",
    inputBackground: "#F5F7FA",
    infoBackground: "#E0F7FA",
    infoText: "#0277BD",
  },
  dark: {
    text: "#FFFFFF",
    textPrimary: "#FFFFFF",
    textSecondary: "#8892A6",
    textTertiary: "#5C6370",
    buttonText: "#FFFFFF",
    tabIconDefault: "#8892A6",
    tabIconSelected: tintColorDark,
    link: "#00D9FF",
    primaryAccent: "#00D9FF",
    backgroundRoot: "#0A0E14",
    backgroundDefault: "#1A1F2E",
    backgroundPrimary: "#1A1F2E",
    backgroundSecondary: "#252B3B",
    backgroundTertiary: "#303848",
    border: "#2A303C",
    divider: "#2A303C",
    localIndicator: "#00FF88",
    cloudIndicator: "#00D9FF",
    destructive: "#FF5C5C",
    userBubble: "#00D9FF",
    assistantBubble: "#1A1F2E",
    inputBackground: "#1A1F2E",
    infoBackground: "#1A3A4A",
    infoText: "#4DD0E1",
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32,
  "4xl": 40,
  "5xl": 48,
  inputHeight: 48,
  buttonHeight: 52,
  screenPadding: 16,
};

export const BorderRadius = {
  xs: 8,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 30,
  "2xl": 40,
  "3xl": 50,
  full: 9999,
};

export const Typography = {
  h1: {
    fontSize: 34,
    lineHeight: 42,
    fontWeight: "700" as const,
  },
  h2: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700" as const,
  },
  h3: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "600" as const,
  },
  h4: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600" as const,
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "400" as const,
  },
  link: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
  code: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "400" as const,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: "system-ui",
    serif: "ui-serif",
    rounded: "ui-rounded",
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded:
      "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
