import { useThemeContext } from "@/contexts/ThemeContext";

export function useTheme() {
  const { theme, isDark, settings, setMode, setPreset, setAccentColor, accentColors, presets } = useThemeContext();

  return {
    theme,
    isDark,
    settings,
    setMode,
    setPreset,
    setAccentColor,
    accentColors,
    presets,
  };
}
