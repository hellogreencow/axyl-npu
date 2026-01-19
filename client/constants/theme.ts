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
    fontWeight: "600" as const,
  },
  h2: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "600" as const,
  },
  h3: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600" as const,
  },
  h4: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600" as const,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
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
    sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "'Söhne Mono', Monaco, 'Andale Mono', 'Ubuntu Mono', monospace",
  },
});
