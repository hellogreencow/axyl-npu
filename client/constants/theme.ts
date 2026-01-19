import { Platform } from "react-native";

const navyBlue = "#1B2838";
const navyDark = "#0F1923";
const white = "#FFFFFF";
const offWhite = "#F8F9FA";
const brown = "#8B7355";
const brownLight = "#A6927A";

export const Colors = {
  light: {
    text: navyBlue,
    textPrimary: navyBlue,
    textSecondary: "#5A6978",
    textTertiary: "#8A95A3",
    buttonText: white,
    tabIconDefault: "#8A95A3",
    tabIconSelected: navyBlue,
    link: brown,
    primaryAccent: brown,
    backgroundRoot: white,
    backgroundDefault: offWhite,
    backgroundPrimary: white,
    backgroundSecondary: "#EEF0F2",
    backgroundTertiary: "#E4E7EB",
    border: "#D1D5DB",
    divider: "#E5E7EB",
    localIndicator: "#4A7C59",
    cloudIndicator: brown,
    destructive: "#C53030",
    userBubble: navyBlue,
    assistantBubble: offWhite,
    inputBackground: offWhite,
    infoBackground: "#EEF0F2",
    infoText: navyBlue,
  },
  dark: {
    text: white,
    textPrimary: white,
    textSecondary: "#9CA3AF",
    textTertiary: "#6B7280",
    buttonText: white,
    tabIconDefault: "#6B7280",
    tabIconSelected: white,
    link: brownLight,
    primaryAccent: brownLight,
    backgroundRoot: navyDark,
    backgroundDefault: navyBlue,
    backgroundPrimary: navyBlue,
    backgroundSecondary: "#243447",
    backgroundTertiary: "#2D4156",
    border: "#374151",
    divider: "#374151",
    localIndicator: "#6B9B7A",
    cloudIndicator: brownLight,
    destructive: "#EF4444",
    userBubble: brownLight,
    assistantBubble: navyBlue,
    inputBackground: navyBlue,
    infoBackground: "#243447",
    infoText: "#D1D5DB",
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
  buttonHeight: 48,
  screenPadding: 16,
};

export const BorderRadius = {
  xs: 0,
  sm: 0,
  md: 0,
  lg: 0,
  xl: 0,
  "2xl": 0,
  "3xl": 0,
  full: 0,
};

export const Typography = {
  h1: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "300" as const,
  },
  h2: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "300" as const,
  },
  h3: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "400" as const,
  },
  h4: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "400" as const,
  },
  link: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
  code: {
    fontSize: 14,
    lineHeight: 20,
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
