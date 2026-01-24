import React, { useState, useCallback, useEffect } from "react";
import { View, StyleSheet, Pressable, Alert, ScrollView, Modal, ActivityIndicator, FlatList, Image, Dimensions, TextInput } from "react-native";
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
import { Spacing, BorderRadius } from "@/constants/theme";
import { useImportChatGPT } from "@/hooks/useConversations";
import { useLocalModels } from "@/hooks/useLocalModels";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";
import type { ThemeMode, ThemePreset } from "@/contexts/ThemeContext";
import { 
  MCPServer, 
  getSavedServers, 
  addMCPServer, 
  removeMCPServer, 
  connectToServer, 
  disconnectFromServer,
  POPULAR_MCP_SERVERS 
} from "@/lib/mcpClient";
import { MCPSetupAssistant } from "@/components/MCPSetupAssistant";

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

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { theme, settings, setMode, setPreset, setCustomAccent, setCustomText, setBackgroundImage, setBackgroundBlur, setLogoColor, setCustomBackground, isDark } = useTheme();
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("");
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [importResults, setImportResults] = useState<{ conversations: number; memories: string[] }>({ conversations: 0, memories: [] });
  
  const [accentHue, setAccentHue] = useState(160);
  const [textHue, setTextHue] = useState(0);
  const [textLightness, setTextLightness] = useState(90);
  const [blurAmount, setBlurAmount] = useState(settings.backgroundBlur ?? 20);
  const [backgroundHue, setBackgroundHue] = useState(0);
  
  const [showMCPModal, setShowMCPModal] = useState(false);
  const [mcpServers, setMcpServers] = useState<MCPServer[]>([]);
  const [newServerName, setNewServerName] = useState("");
  const [newServerUrl, setNewServerUrl] = useState("");
  const [mcpConnecting, setMcpConnecting] = useState<string | null>(null);
  const [mcpViewMode, setMcpViewMode] = useState<"servers" | "assistant">("assistant");

  useEffect(() => {
    loadMCPServers();
  }, []);

  const loadMCPServers = async () => {
    const servers = await getSavedServers();
    setMcpServers(servers);
  };

  const handleAddMCPServer = async () => {
    if (!newServerName.trim() || !newServerUrl.trim()) {
      Alert.alert("Error", "Please enter both name and URL");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await addMCPServer(newServerName.trim(), newServerUrl.trim());
      setNewServerName("");
      setNewServerUrl("");
      await loadMCPServers();
    } catch (e) {
      Alert.alert("Error", "Failed to add server");
    }
  };

  const handleConnectMCP = async (server: MCPServer) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMcpConnecting(server.id);
    try {
      if (server.status === "connected") {
        await disconnectFromServer(server.id);
      } else {
        await connectToServer(server.id);
      }
      await loadMCPServers();
    } catch (e) {
      Alert.alert("Connection Failed", String(e));
    } finally {
      setMcpConnecting(null);
    }
  };

  const handleRemoveMCP = async (server: MCPServer) => {
    Alert.alert("Remove Server", `Remove "${server.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          await removeMCPServer(server.id);
          await loadMCPServers();
        },
      },
    ]);
  };

  const getMCPStatus = () => {
    const connected = mcpServers.filter(s => s.status === "connected").length;
    if (connected > 0) return `${connected} connected`;
    if (mcpServers.length > 0) return `${mcpServers.length} configured`;
    return "none";
  };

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

  const handleImportChatGPT = async () => {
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
      const data = JSON.parse(content);

      setImportStatus("importing conversations...");
      await new Promise(r => setTimeout(r, 500));
      
      setImportStatus("analyzing with grok 4.1...");
      const importResult = await importChatGPT.mutateAsync(data);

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
      Alert.alert("Import Failed", "Could not import the file. Make sure it's a valid ChatGPT export.");
    }
  };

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
    const color = hslToHex(value, 70, 50);
    setCustomAccent(color);
  }, [setCustomAccent]);

  const handleTextChange = useCallback((hue: number, lightness: number) => {
    const color = hslToHex(hue, 10, lightness);
    setCustomText(color);
  }, [setCustomText]);

  const handleResetColors = useCallback(() => {
    setCustomAccent(undefined);
    setCustomText(undefined);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [setCustomAccent, setCustomText]);

  const handlePickBackgroundImage = async () => {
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
  };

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
    >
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
          minimumTrackTintColor={theme.textSecondary}
          maximumTrackTintColor={theme.backgroundSecondary}
          thumbTintColor={currentTextColor}
        />
      </View>

      <Pressable onPress={handleResetColors} style={styles.resetRow}>
        <ThemedText style={{ color: theme.textTertiary }}>reset colors</ThemedText>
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
        onPress={() => setShowMCPModal(true)}
      >
        <ThemedText style={{ color: theme.text }}>mcp servers</ThemedText>
        <ThemedText style={{ color: theme.textTertiary }}>{getMCPStatus()}</ThemedText>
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

      <Modal
        visible={showMCPModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMCPModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.mcpModal, { backgroundColor: theme.backgroundSecondary }]}>
            <View style={styles.mcpTabs}>
              <Pressable
                style={[
                  styles.mcpTab,
                  mcpViewMode === "assistant" && { borderBottomColor: theme.primaryAccent, borderBottomWidth: 2 },
                ]}
                onPress={() => setMcpViewMode("assistant")}
              >
                <Feather name="cpu" size={14} color={mcpViewMode === "assistant" ? theme.primaryAccent : theme.textSecondary} />
                <ThemedText style={{ color: mcpViewMode === "assistant" ? theme.text : theme.textSecondary, fontSize: 13 }}>
                  ai setup
                </ThemedText>
              </Pressable>
              <Pressable
                style={[
                  styles.mcpTab,
                  mcpViewMode === "servers" && { borderBottomColor: theme.primaryAccent, borderBottomWidth: 2 },
                ]}
                onPress={() => setMcpViewMode("servers")}
              >
                <Feather name="server" size={14} color={mcpViewMode === "servers" ? theme.primaryAccent : theme.textSecondary} />
                <ThemedText style={{ color: mcpViewMode === "servers" ? theme.text : theme.textSecondary, fontSize: 13 }}>
                  servers ({mcpServers.length})
                </ThemedText>
              </Pressable>
            </View>

            {mcpViewMode === "assistant" ? (
              <MCPSetupAssistant
                onServerAdded={async () => {
                  await loadMCPServers();
                }}
                onClose={() => setShowMCPModal(false)}
              />
            ) : (
              <ScrollView style={styles.mcpServersView} showsVerticalScrollIndicator={false}>
                {mcpServers.length > 0 ? (
                  <View style={styles.mcpServersList}>
                    {mcpServers.map((server) => (
                      <View key={server.id} style={[styles.mcpServerRow, { backgroundColor: theme.backgroundDefault }]}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.xs }}>
                            <ThemedText style={{ fontWeight: "500" }}>{server.name}</ThemedText>
                            {server.status === "connected" ? (
                              <View style={[styles.statusDot, { backgroundColor: theme.localIndicator }]} />
                            ) : null}
                          </View>
                          <ThemedText style={{ color: theme.textTertiary, fontSize: 11 }} numberOfLines={1}>
                            {server.url}
                          </ThemedText>
                          {server.tools && server.tools.length > 0 ? (
                            <ThemedText style={{ color: theme.primaryAccent, fontSize: 10, marginTop: 2 }}>
                              {server.tools.length} tools available
                            </ThemedText>
                          ) : null}
                        </View>
                        <View style={styles.mcpServerActions}>
                          <Pressable 
                            onPress={() => handleConnectMCP(server)}
                            style={[styles.mcpActionBtn, { backgroundColor: server.status === "connected" ? theme.localIndicator + "20" : theme.backgroundSecondary }]}
                          >
                            <Feather 
                              name={server.status === "connected" ? "link-2" : "link"} 
                              size={14} 
                              color={server.status === "connected" ? theme.localIndicator : theme.textSecondary} 
                            />
                          </Pressable>
                          <Pressable 
                            onPress={() => handleRemoveMCP(server)}
                            style={[styles.mcpActionBtn, { backgroundColor: theme.backgroundSecondary }]}
                          >
                            <Feather name="trash-2" size={14} color={theme.destructive} />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={{ alignItems: "center", paddingVertical: Spacing.xl }}>
                    <Feather name="server" size={32} color={theme.textTertiary} />
                    <ThemedText style={{ color: theme.textTertiary, marginTop: Spacing.sm }}>
                      no servers configured
                    </ThemedText>
                    <ThemedText style={{ color: theme.textTertiary, fontSize: 12 }}>
                      use ai setup to add servers
                    </ThemedText>
                  </View>
                )}

                <View style={[styles.mcpDivider, { backgroundColor: theme.border }]} />

                <ThemedText style={{ color: theme.textSecondary, fontSize: 11, marginBottom: Spacing.sm }}>
                  add manually
                </ThemedText>
                <TextInput
                  value={newServerName}
                  onChangeText={setNewServerName}
                  placeholder="server name"
                  placeholderTextColor={theme.textTertiary}
                  style={[styles.mcpInput, { backgroundColor: theme.backgroundDefault, color: theme.text }]}
                />
                <TextInput
                  value={newServerUrl}
                  onChangeText={setNewServerUrl}
                  placeholder="ws://localhost:3001/mcp"
                  placeholderTextColor={theme.textTertiary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.mcpInput, { backgroundColor: theme.backgroundDefault, color: theme.text }]}
                />
                <Pressable 
                  onPress={handleAddMCPServer}
                  style={[styles.mcpAddBtn, { backgroundColor: theme.primaryAccent }]}
                >
                  <Feather name="plus" size={16} color="#FFFFFF" />
                  <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", marginLeft: Spacing.xs }}>add server</ThemedText>
                </Pressable>
              </ScrollView>
            )}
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
    borderRadius: BorderRadius.lg,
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
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
  },
  mcpServerActions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  mcpActionBtn: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  mcpDivider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  mcpInput: {
    height: 40,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
    marginBottom: Spacing.sm,
  },
  mcpAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  mcpPopularRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
  },
  mcpTabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(128,128,128,0.2)",
    marginBottom: Spacing.md,
  },
  mcpTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  mcpServersView: {
    flex: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
