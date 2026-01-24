import { Platform } from "react-native";

export const Colors = {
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
    textTertiary: "#666666",
    buttonText: "#FFFFFF",
    tabIconDefault: "#8E8E8E",
    tabIconSelected: "#ECECEC",
    link: "#10A37F",
    primaryAccent: "#10A37F",
    backgroundRoot: "#000000",
    backgroundDefault: "#000000",
    backgroundPrimary: "#000000",
    backgroundSecondary: "#121212",
    backgroundTertiary: "#1A1A1A",
    border: "#1A1A1A",
    divider: "#1A1A1A",
    localIndicator: "#10A37F",
    cloudIndicator: "#10A37F",
    destructive: "#EF4444",
    userBubble: "#000000",
    assistantBubble: "#000000",
    inputBackground: "#000000",
    infoBackground: "#1A3D2E",
    infoText: "#6EE7B7",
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
  inputHeight: 52,
  buttonHeight: 48,
  screenPadding: 16,
};

export const BorderRadius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 28,
  full: 9999,
};

export const Typography = {
  h1: {
    fontSize: 28,
    lineHeight: 36,
    fontFamily: "Manrope_600SemiBold",
  },
  h2: {
    fontSize: 24,
    lineHeight: 32,
    fontFamily: "Manrope_600SemiBold",
  },
  h3: {
    fontSize: 20,
    lineHeight: 28,
    fontFamily: "Manrope_600SemiBold",
  },
  h4: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: "Manrope_600SemiBold",
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: "Manrope_400Regular",
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: "Manrope_400Regular",
  },
  link: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: "Manrope_400Regular",
  },
  code: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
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
    sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "'Söhne Mono', Monaco, 'Andale Mono', 'Ubuntu Mono', monospace",
  },
});
