import { useThemeContext } from "@/contexts/ThemeContext";

export function useTheme() {
  const { theme, isDark, settings, setMode, setPreset, setAccentColor, setCustomAccent, setCustomText, setBackgroundImage, setBackgroundBlur, setLogoColor, setCustomBackground, setLiquidGlassEnabled, accentColors, presets } = useThemeContext();

  return {
    theme,
    isDark,
    settings,
    setMode,
    setPreset,
    setAccentColor,
    setCustomAccent,
    setCustomText,
    setBackgroundImage,
    setBackgroundBlur,
    setLogoColor,
    setCustomBackground,
    setLiquidGlassEnabled,
    accentColors,
    presets,
  };
}
