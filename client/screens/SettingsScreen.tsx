import React, { useState, useCallback, useEffect, useRef } from "react";
import { View, StyleSheet, Pressable, Alert, ScrollView, Modal, ActivityIndicator, FlatList, Image, Dimensions, TextInput, Platform } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withSequence, Easing } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import Slider from "@react-native-community/slider";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useImportChatGPT } from "@/hooks/useConversations";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { SettingsStackParamList } from "@/navigation/SettingsStackNavigator";
import type { ThemeMode, ThemePreset } from "@/contexts/ThemeContext";
import type { CompositeNavigationProp } from "@react-navigation/native";

type SettingsNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<SettingsStackParamList>,
  NativeStackNavigationProp<RootStackParamList>
>;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const MODE_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "system" },
  { value: "light", label: "light" },
  { value: "dark", label: "dark" },
];

const PRESET_OPTIONS: { value: ThemePreset; label: string }[] = [
  { value: "default", label: "default" },
  { value: "midnight", label: "midnight" },
  { value: "oled", label: "terminal" },
  { value: "cream", label: "cream" },
  { value: "ocean", label: "ocean" },
  { value: "forest", label: "forest" },
  { value: "watchfuleye", label: "watchfuleye" },
];

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const PREVIEW_WIDTH = SCREEN_WIDTH - Spacing.lg * 2;
const PREVIEW_HEIGHT = 180;

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function hexToHue(hex: string): number {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return 160;
  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  if (max !== min) {
    const d = max - min;
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) * 60; break;
      case g: h = ((b - r) / d + 2) * 60; break;
      case b: h = ((r - g) / d + 4) * 60; break;
    }
  }
  return Math.round(h);
}

function CreditsSection() {
  const navigation = useNavigation<NavigationProp>();
  const { theme } = useTheme();
  const { credits, user, logout } = useAuth();
  
  const currentCredits = credits ? parseFloat(credits.credits) : 0;
  const tier = credits?.subscriptionTier || "free";
  
  // Occasional spin animation
  const rotation = useSharedValue(0);
  
  useEffect(() => {
    const doSpin = () => {
      rotation.value = withSequence(
        withTiming(360, { duration: 600, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: 0 })
      );
    };
    
    // Random interval between 8-15 seconds
    const scheduleNextSpin = () => {
      const delay = 8000 + Math.random() * 7000;
      return setTimeout(() => {
        doSpin();
        scheduleNextSpin();
      }, delay);
    };
    
    const timer = scheduleNextSpin();
    return () => clearTimeout(timer);
  }, []);
  
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotation.value}deg` }],
  }));

  return (
    <>
      <Pressable
        style={creditsStyles.balanceRow}
        onPress={() => navigation.navigate("Subscription")}
      >
        <View>
          <ThemedText style={[creditsStyles.balanceLabel, { color: theme.textTertiary }]}>balance</ThemedText>
          <Animated.Text style={[creditsStyles.balance, { color: theme.text }, animatedStyle]}>
            {currentCredits.toFixed(1)}
          </Animated.Text>
        </View>
        <View style={creditsStyles.tierBadge}>
          <ThemedText style={[creditsStyles.tierText, { color: theme.textSecondary }]}>{tier}</ThemedText>
        </View>
      </Pressable>

      <Pressable
        style={creditsStyles.textRow}
        onPress={() => navigation.navigate("Subscription")}
      >
        <ThemedText style={{ color: theme.text }}>subscription</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>manage</ThemedText>
      </Pressable>

      {user ? (
        <Pressable
          style={creditsStyles.textRow}
          onPress={() => {
            logout();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }}
        >
          <ThemedText style={{ color: theme.text }}>logout</ThemedText>
          <ThemedText style={{ color: theme.textTertiary }}>{user.username}</ThemedText>
        </Pressable>
      ) : null}
    </>
  );
}

const creditsStyles = StyleSheet.create({
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md + 4,
  },
  balanceLabel: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 2,
  },
  balance: {
    fontSize: 42,
    fontWeight: "200",
    lineHeight: 48,
  },
  tierBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  tierText: {
    fontSize: 14,
  },
  textRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
});

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { theme, settings, setMode, setPreset, setCustomAccent, setCustomText, setCustomTextSecondary, setCustomTextTertiary, setCustomBorder, setCustomInputBackground, setCustomUserBubble, setCustomAssistantBubble, setBackgroundImage, setBackgroundBlur, setLogoColor, setCustomBackground, setLiquidGlassEnabled, resetAllCustomColors, isDark } = useTheme();
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("");
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [importResults, setImportResults] = useState<{ conversations: number; memories: string[] }>({ conversations: 0, memories: [] });
  
  const [accentHue, setAccentHue] = useState(() => settings.customAccent ? hexToHue(settings.customAccent) : 160);
  const [textHue, setTextHue] = useState(0);
  const [textLightness, setTextLightness] = useState(90);
  const [blurAmount, setBlurAmount] = useState(settings.backgroundBlur ?? 20);
  const [backgroundHue, setBackgroundHue] = useState(0);
  const [showMoreColors, setShowMoreColors] = useState(false);
  const [secondaryLightness, setSecondaryLightness] = useState(isDark ? 60 : 40);
  const [tertiaryLightness, setTertiaryLightness] = useState(isDark ? 50 : 55);
  const [borderLightness, setBorderLightness] = useState(isDark ? 20 : 85);
  const [inputBgLightness, setInputBgLightness] = useState(isDark ? 10 : 96);
  const [userBubbleLightness, setUserBubbleLightness] = useState(isDark ? 15 : 95);
  const [assistantBubbleLightness, setAssistantBubbleLightness] = useState(isDark ? 8 : 100);
  

  const handleBackgroundHueChange = (hue: number) => {
    setBackgroundHue(hue);
    const lightness = isDark ? 8 : 95;
    const saturation = 15;
    const color = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
    setCustomBackground(color);
    Haptics.selectionAsync();
  };

  const importChatGPT = useImportChatGPT();
  const { downloadedModels, selectedModel, serviceStatus } = useLocalModels();

  const handleImportChatGPT = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      setIsImporting(true);
      setImportStatus("reading file...");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const fileUri = result.assets[0].uri;
      const content = await FileSystem.readAsStringAsync(fileUri);
      let data: unknown;
      try {
        data = JSON.parse(content);
      } catch {
        Alert.alert("Import Failed", "The file isn't valid JSON. Please select a conversations.json file.");
        setIsImporting(false);
        return;
      }

      setImportStatus("importing conversations...");
      await new Promise(r => setTimeout(r, 500));
      
      setImportStatus("analyzing with ai...");
      const importResult = await importChatGPT.mutateAsync({ data: data as any, userId: user?.id || "" });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setImportResults({
        conversations: importResult.importedCount,
        memories: importResult.memories || [],
      });
      setIsImporting(false);
      setShowResultsModal(true);
    } catch (error) {
      console.error("Import error:", error);
      setIsImporting(false);
      const errMsg = error instanceof Error ? error.message : "";
      const serverErr = errMsg.includes("No conversations found") 
        ? "No conversations were found in this file. Try a ChatGPT conversations.json export."
        : "Something went wrong during import. Check that the file contains conversation data.";
      Alert.alert("Import Failed", serverErr);
    }
  }, [importChatGPT, user?.id]);

  const getLocalModelStatus = () => {
    if (serviceStatus.isLoaded && selectedModel) {
      return selectedModel.name;
    }
    if (downloadedModels.length > 0) {
      return `${downloadedModels.length} downloaded`;
    }
    return "none";
  };

  const handleModeChange = (mode: ThemeMode) => {
    setMode(mode);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handlePresetChange = (preset: ThemePreset) => {
    setPreset(preset);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleAccentHueChange = useCallback((value: number) => {
    setAccentHue(value);
  }, []);

  const handleAccentSlidingComplete = useCallback((value: number) => {
    const color = hslToHex(value, 70, 50);
    setCustomAccent(color);
  }, [setCustomAccent]);

  const handleTextChange = useCallback((hue: number, lightness: number) => {
    const color = hslToHex(hue, 10, lightness);
    setCustomText(color);
  }, [setCustomText]);

  const handleResetColors = useCallback(() => {
    resetAllCustomColors();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [resetAllCustomColors]);

  const handlePickBackgroundImage = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets?.[0]) {
        setBackgroundImage(result.assets[0].uri);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (error) {
      console.error("Image picker error:", error);
    }
  }, [setBackgroundImage]);

  const handleClearBackgroundImage = useCallback(() => {
    setBackgroundImage(undefined);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [setBackgroundImage]);

  const handleBlurChange = useCallback((value: number) => {
    setBlurAmount(value);
    setBackgroundBlur(value);
  }, [setBackgroundBlur]);

  const currentAccentColor = hslToHex(accentHue, 70, 50);
  const currentTextColor = hslToHex(textHue, 10, textLightness);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
      ]}
      removeClippedSubviews={Platform.OS !== 'web'}
      scrollEventThrottle={16}
    >
      <CreditsSection />

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        mode
      </ThemedText>
      <View style={styles.optionRow}>
        {MODE_OPTIONS.map((option, i) => (
          <Pressable
            key={option.value}
            onPress={() => handleModeChange(option.value)}
          >
            <ThemedText 
              style={[
                styles.optionText,
                { color: settings.mode === option.value ? theme.text : theme.textTertiary }
              ]}
            >
              {option.label}{i < MODE_OPTIONS.length - 1 ? " / " : ""}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        theme
      </ThemedText>
      <View style={styles.optionRow}>
        {PRESET_OPTIONS.map((option, i) => (
          <Pressable
            key={option.value}
            onPress={() => handlePresetChange(option.value)}
          >
            <ThemedText 
              style={[
                styles.optionText,
                { color: settings.preset === option.value ? theme.text : theme.textTertiary }
              ]}
            >
              {option.label}{i < PRESET_OPTIONS.length - 1 ? " / " : ""}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        liquid glass buttons
      </ThemedText>
      <View style={styles.optionRow}>
        <Pressable onPress={() => { setLiquidGlassEnabled(true); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}>
          <ThemedText 
            style={[
              styles.optionText,
              { color: (settings.liquidGlassEnabled !== false) ? theme.text : theme.textTertiary }
            ]}
          >
            on / 
          </ThemedText>
        </Pressable>
        <Pressable onPress={() => { setLiquidGlassEnabled(false); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}>
          <ThemedText 
            style={[
              styles.optionText,
              { color: (settings.liquidGlassEnabled === false) ? theme.text : theme.textTertiary }
            ]}
          >
            off
          </ThemedText>
        </Pressable>
      </View>

      {settings.preset === "watchfuleye" ? (
        <>
          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            logo color
          </ThemedText>
          <View style={styles.optionRow}>
            <Pressable onPress={() => { setLogoColor("white"); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}>
              <ThemedText 
                style={[
                  styles.optionText,
                  { color: (settings.logoColor ?? (isDark ? "white" : "black")) === "white" ? theme.text : theme.textTertiary }
                ]}
              >
                white / 
              </ThemedText>
            </Pressable>
            <Pressable onPress={() => { setLogoColor("black"); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}>
              <ThemedText 
                style={[
                  styles.optionText,
                  { color: (settings.logoColor ?? (isDark ? "white" : "black")) === "black" ? theme.text : theme.textTertiary }
                ]}
              >
                black
              </ThemedText>
            </Pressable>
          </View>
        </>
      ) : null}

      {!settings.backgroundImage ? (
        <>
          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            background color
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customBackground || theme.backgroundRoot }]} />
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={360}
              value={backgroundHue}
              onValueChange={handleBackgroundHueChange}
              minimumTrackTintColor={settings.customBackground || theme.backgroundRoot}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customBackground || "#333"}
            />
          </View>
        </>
      ) : null}

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        accent color
      </ThemedText>
      <View style={styles.sliderRow}>
        <View style={[styles.colorPreview, { backgroundColor: currentAccentColor }]} />
        <Slider
          style={styles.slider}
          minimumValue={0}
          maximumValue={360}
          value={accentHue}
          onValueChange={handleAccentHueChange}
          onSlidingComplete={handleAccentSlidingComplete}
          minimumTrackTintColor={currentAccentColor}
          maximumTrackTintColor={theme.backgroundSecondary}
          thumbTintColor={currentAccentColor}
        />
      </View>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
        text color
      </ThemedText>
      <View style={styles.sliderRow}>
        <View style={[styles.colorPreview, { backgroundColor: currentTextColor }]} />
        <Slider
          style={styles.slider}
          minimumValue={20}
          maximumValue={100}
          value={textLightness}
          onValueChange={(v) => {
            setTextLightness(v);
            handleTextChange(textHue, v);
          }}
          minimumTrackTintColor={currentTextColor}
          maximumTrackTintColor={theme.backgroundSecondary}
          thumbTintColor={currentTextColor}
        />
      </View>

      <Pressable 
        onPress={() => { setShowMoreColors(!showMoreColors); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} 
        style={styles.resetRow}
      >
        <ThemedText style={{ color: theme.textSecondary }}>
          {showMoreColors ? "hide advanced colors" : "more colors"}
        </ThemedText>
      </Pressable>

      {showMoreColors ? (
        <>
          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            secondary text
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customTextSecondary || theme.textSecondary }]} />
            <Slider
              style={styles.slider}
              minimumValue={20}
              maximumValue={80}
              value={secondaryLightness}
              onValueChange={(v) => {
                setSecondaryLightness(v);
                setCustomTextSecondary(hslToHex(0, 0, v));
              }}
              minimumTrackTintColor={settings.customTextSecondary || theme.textSecondary}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customTextSecondary || theme.textSecondary}
            />
          </View>

          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            tertiary text
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customTextTertiary || theme.textTertiary }]} />
            <Slider
              style={styles.slider}
              minimumValue={20}
              maximumValue={80}
              value={tertiaryLightness}
              onValueChange={(v) => {
                setTertiaryLightness(v);
                setCustomTextTertiary(hslToHex(0, 0, v));
              }}
              minimumTrackTintColor={settings.customTextTertiary || theme.textTertiary}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customTextTertiary || theme.textTertiary}
            />
          </View>

          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            borders
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customBorder || theme.border }]} />
            <Slider
              style={styles.slider}
              minimumValue={5}
              maximumValue={95}
              value={borderLightness}
              onValueChange={(v) => {
                setBorderLightness(v);
                setCustomBorder(hslToHex(0, 0, v));
              }}
              minimumTrackTintColor={settings.customBorder || theme.border}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customBorder || theme.border}
            />
          </View>

          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            input background
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customInputBackground || theme.inputBackground }]} />
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={100}
              value={inputBgLightness}
              onValueChange={(v) => {
                setInputBgLightness(v);
                setCustomInputBackground(hslToHex(0, 0, v));
              }}
              minimumTrackTintColor={settings.customInputBackground || theme.inputBackground}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customInputBackground || theme.inputBackground}
            />
          </View>

          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            your messages
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customUserBubble || theme.userBubble }]} />
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={100}
              value={userBubbleLightness}
              onValueChange={(v) => {
                setUserBubbleLightness(v);
                setCustomUserBubble(hslToHex(0, 0, v));
              }}
              minimumTrackTintColor={settings.customUserBubble || theme.userBubble}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customUserBubble || theme.userBubble}
            />
          </View>

          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            ai messages
          </ThemedText>
          <View style={styles.sliderRow}>
            <View style={[styles.colorPreview, { backgroundColor: settings.customAssistantBubble || theme.assistantBubble }]} />
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={100}
              value={assistantBubbleLightness}
              onValueChange={(v) => {
                setAssistantBubbleLightness(v);
                setCustomAssistantBubble(hslToHex(0, 0, v));
              }}
              minimumTrackTintColor={settings.customAssistantBubble || theme.assistantBubble}
              maximumTrackTintColor={theme.backgroundSecondary}
              thumbTintColor={settings.customAssistantBubble || theme.assistantBubble}
            />
          </View>
        </>
      ) : null}

      <Pressable onPress={handleResetColors} style={styles.resetRow}>
        <ThemedText style={{ color: theme.destructive }}>reset all colors</ThemedText>
      </Pressable>

      <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary, marginTop: Spacing.xl }]}>
        background image
      </ThemedText>
      
      <View style={styles.backgroundPreviewContainer}>
        <View style={[styles.backgroundPreview, { backgroundColor: theme.backgroundDefault }]}>
          {settings.backgroundImage ? (
            <>
              <Image
                source={{ uri: settings.backgroundImage }}
                style={styles.backgroundPreviewImage}
                resizeMode="cover"
              />
              <BlurView
                intensity={blurAmount}
                tint={theme.backgroundRoot === "#000000" || theme.backgroundRoot.toLowerCase().includes("0a0a0a") ? "dark" : "light"}
                style={styles.blurOverlay}
              />
              <View style={styles.previewContent}>
                <ThemedText style={[styles.previewText, { color: theme.text }]}>
                  hello, this is a preview
                </ThemedText>
                <ThemedText style={[styles.previewSubtext, { color: theme.textSecondary }]}>
                  blur: {Math.round(blurAmount)}
                </ThemedText>
              </View>
            </>
          ) : (
            <View style={styles.previewContent}>
              <Feather name="image" size={32} color={theme.textTertiary} />
              <ThemedText style={[styles.previewSubtext, { color: theme.textTertiary, marginTop: Spacing.sm }]}>
                no image selected
              </ThemedText>
            </View>
          )}
        </View>
      </View>

      {settings.backgroundImage ? (
        <>
          <ThemedText style={[styles.sectionLabel, { color: theme.textTertiary }]}>
            blur amount
          </ThemedText>
          <Slider
            style={styles.fullSlider}
            minimumValue={0}
            maximumValue={100}
            value={blurAmount}
            onValueChange={handleBlurChange}
            minimumTrackTintColor={theme.primaryAccent}
            maximumTrackTintColor={theme.backgroundSecondary}
            thumbTintColor={theme.primaryAccent}
          />
          
          <View style={styles.backgroundButtonRow}>
            <Pressable onPress={handlePickBackgroundImage} style={styles.backgroundButton}>
              <ThemedText style={{ color: theme.textSecondary }}>change image</ThemedText>
            </Pressable>
            <Pressable onPress={handleClearBackgroundImage} style={styles.backgroundButton}>
              <ThemedText style={{ color: theme.destructive }}>remove</ThemedText>
            </Pressable>
          </View>
        </>
      ) : (
        <Pressable onPress={handlePickBackgroundImage} style={styles.selectImageButton}>
          <ThemedText style={{ color: theme.textSecondary }}>select image</ThemedText>
        </Pressable>
      )}

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("LocalModels")}
      >
        <ThemedText style={{ color: theme.text }}>local models</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>{getLocalModelStatus()}</ThemedText>
      </Pressable>

      <Pressable 
        style={styles.textRow}
        onPress={() => (navigation as SettingsNavigationProp).navigate("AITools")}
      >
        <ThemedText style={{ color: theme.text }}>ai tools</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>2 active</ThemedText>
      </Pressable>

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("SystemPrompt")}
      >
        <ThemedText style={{ color: theme.text }}>system prompt</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>
          {settings.customSystemPrompt ? "custom" : "default"}
        </ThemedText>
      </Pressable>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("Memory")}
      >
        <ThemedText style={{ color: theme.text }}>memory</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>what i know</ThemedText>
      </Pressable>

      <Pressable 
        style={styles.textRow}
        onPress={() => navigation.navigate("KnowledgeGraph")}
      >
        <ThemedText style={{ color: theme.text }}>knowledge graph</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>your unique map</ThemedText>
      </Pressable>

      <Pressable 
        style={styles.textRow}
        onPress={isImporting ? undefined : handleImportChatGPT}
      >
        <ThemedText style={{ color: theme.text }}>import chatgpt</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>
          {isImporting ? importStatus : "conversations.json"}
        </ThemedText>
      </Pressable>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.textRow}>
        <ThemedText style={{ color: theme.textTertiary }}>version</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>1.0.0</ThemedText>
      </View>

      <Modal
        visible={isImporting}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.loadingModal, { backgroundColor: theme.backgroundSecondary }]}>
            <ActivityIndicator size="small" color={theme.text} />
            <ThemedText style={[styles.loadingText, { color: theme.text }]}>{importStatus}</ThemedText>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showResultsModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.resultsModal, { backgroundColor: theme.backgroundSecondary }]}>
            <ThemedText style={{ marginBottom: Spacing.md }}>
              imported {importResults.conversations} conversations
            </ThemedText>

            {importResults.memories.length > 0 ? (
              <>
                <ThemedText style={[styles.memoriesLabel, { color: theme.textTertiary }]}>
                  {importResults.memories.length} things learned:
                </ThemedText>
                <FlatList
                  data={importResults.memories}
                  keyExtractor={(item, index) => `${index}`}
                  style={styles.memoriesList}
                  renderItem={({ item }) => (
                    <ThemedText style={[styles.memoryText, { color: theme.textSecondary }]}>
                      - {item}
                    </ThemedText>
                  )}
                />
              </>
            ) : (
              <ThemedText style={{ color: theme.textTertiary }}>
                no new insights
              </ThemedText>
            )}

            <Pressable
              style={styles.doneButton}
              onPress={() => setShowResultsModal(false)}
            >
              <ThemedText style={{ color: theme.text }}>done</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  sectionLabel: {
    fontSize: 12,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  optionText: {
    fontSize: 16,
  },
  sliderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  slider: {
    flex: 1,
    height: 40,
  },
  colorPreview: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  resetRow: {
    marginTop: Spacing.sm,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.lg,
  },
  textRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingModal: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
  },
  loadingText: {
    fontSize: 14,
  },
  resultsModal: {
    margin: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
    maxHeight: "70%",
    width: "85%",
  },
  memoriesLabel: {
    fontSize: 12,
    marginBottom: Spacing.sm,
  },
  memoriesList: {
    maxHeight: 200,
  },
  memoryText: {
    fontSize: 14,
    marginBottom: Spacing.xs,
  },
  doneButton: {
    marginTop: Spacing.lg,
    paddingVertical: Spacing.sm,
    alignItems: "center",
  },
  backgroundPreviewContainer: {
    marginTop: Spacing.sm,
  },
  backgroundPreview: {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  backgroundPreviewImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  blurOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  previewContent: {
    justifyContent: "center",
    alignItems: "center",
  },
  previewText: {
    fontSize: 16,
    fontFamily: "Manrope_600SemiBold",
  },
  previewSubtext: {
    fontSize: 12,
  },
  fullSlider: {
    width: "100%",
    height: 40,
  },
  backgroundButtonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.sm,
  },
  backgroundButton: {
    paddingVertical: Spacing.sm,
  },
  selectImageButton: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  mcpModal: {
    width: "90%",
    maxWidth: 400,
    maxHeight: "80%",
    padding: Spacing.lg,
  },
  mcpModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  mcpServersList: {
    marginBottom: Spacing.sm,
  },
  mcpServerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: Spacing.sm,
  },
  mcpServerActions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  mcpDivider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  mcpInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  mcpInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
  },
  mcpAddBtn: {
    paddingVertical: Spacing.sm,
  },
  mcpTabs: {
    flexDirection: "row",
    gap: Spacing.lg,
    marginBottom: Spacing.md,
  },
  mcpTab: {},
  mcpServersView: {
    flex: 1,
  },
});
