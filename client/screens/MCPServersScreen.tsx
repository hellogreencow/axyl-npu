import React, { useState } from "react";
import { View, StyleSheet, Pressable, TextInput, Alert, ScrollView, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { POPULAR_MCP_SERVERS } from "@/lib/mcpClient";

interface MCPServerDB {
  id: number;
  userId: string;
  name: string;
  url: string;
  description: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export function MCPServersScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [newServerName, setNewServerName] = useState("");
  const [newServerUrl, setNewServerUrl] = useState("");

  const { data: servers = [], isLoading: loading } = useQuery<MCPServerDB[]>({
    queryKey: ["/api/mcp-servers", { userId }],
    queryFn: async () => {
      if (!userId) return [];
      const res = await fetch(`${getApiUrl()}/api/mcp-servers?userId=${userId}`);
      if (!res.ok) throw new Error("Failed to fetch MCP servers");
      return res.json();
    },
    enabled: !!userId,
  });

  const addServerMutation = useMutation({
    mutationFn: async ({ name, url, description }: { name: string; url: string; description?: string }) => {
      const res = await apiRequest("POST", "/api/mcp-servers", { userId, name, url, description });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/mcp-servers"] });
    },
  });

  const toggleServerMutation = useMutation({
    mutationFn: async ({ id, enabled }: { id: number; enabled: boolean }) => {
      const res = await apiRequest("PATCH", `/api/mcp-servers/${id}`, { userId, enabled });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/mcp-servers"] });
    },
  });

  const removeServerMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/mcp-servers/${id}?userId=${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/mcp-servers"] });
    },
  });

  const handleAddServer = async () => {
    if (!newServerName.trim() || !newServerUrl.trim()) {
      Alert.alert("Error", "Please enter both name and URL");
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    try {
      await addServerMutation.mutateAsync({ name: newServerName.trim(), url: newServerUrl.trim() });
      setShowAddModal(false);
      setNewServerName("");
      setNewServerUrl("");
    } catch (e) {
      Alert.alert("Error", "Failed to add server");
    }
  };

  const handleConnect = async (server: MCPServerDB) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    try {
      await toggleServerMutation.mutateAsync({ id: server.id, enabled: !server.enabled });
    } catch (e) {
      Alert.alert("Toggle Failed", String(e));
    }
  };

  const handleRemove = (server: MCPServerDB) => {
    Alert.alert(
      "Remove Server",
      `Are you sure you want to remove "${server.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            await removeServerMutation.mutateAsync(server.id);
          },
        },
      ]
    );
  };

  const getStatusColor = (enabled: boolean) => {
    return enabled ? theme.localIndicator : theme.textSecondary;
  };

  const getStatusLabel = (enabled: boolean) => {
    return enabled ? "Enabled" : "Disabled";
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: insets.bottom + Spacing["3xl"],
        },
      ]}
    >
      <View style={styles.header}>
        <ThemedText type="h2">
          MCP Servers
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
          Connect to Model Context Protocol servers for extended capabilities
        </ThemedText>
      </View>

      <Card elevation={1} style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            YOUR SERVERS ({servers.length})
          </ThemedText>
          <Pressable
            onPress={() => setShowAddModal(true)}
            style={({ pressed }) => [
              styles.addButton,
              { backgroundColor: pressed ? theme.primaryAccent + "40" : theme.primaryAccent + "20" }
            ]}
          >
            <Feather name="plus" size={16} color={theme.primaryAccent} />
            <ThemedText type="small" style={{ color: theme.primaryAccent, fontWeight: "600" }}>
              Add
            </ThemedText>
          </Pressable>
        </View>

        {servers.length === 0 ? (
          <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center", padding: Spacing.lg }}>
            No MCP servers configured. Add one to extend Jarvis's capabilities.
          </ThemedText>
        ) : (
          servers.map((server, index) => (
            <View key={server.id}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              ) : null}
              <View style={styles.serverRow}>
                <View style={styles.serverInfo}>
                  <View style={styles.serverHeader}>
                    <ThemedText type="body" style={{ fontWeight: "600" }}>
                      {server.name}
                    </ThemedText>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(server.enabled) + "20" }]}>
                      <View style={[styles.statusDot, { backgroundColor: getStatusColor(server.enabled) }]} />
                      <ThemedText type="small" style={{ color: getStatusColor(server.enabled), fontSize: 10 }}>
                        {getStatusLabel(server.enabled)}
                      </ThemedText>
                    </View>
                  </View>
                  <ThemedText 
                    type="small" 
                    style={{ color: theme.textSecondary }}
                    numberOfLines={1}
                  >
                    {server.url}
                  </ThemedText>
                  {server.description ? (
                    <ThemedText 
                      type="small" 
                      style={{ color: theme.textTertiary, marginTop: 4 }}
                    >
                      {server.description}
                    </ThemedText>
                  ) : null}
                </View>
                <View style={styles.serverActions}>
                  <Pressable
                    onPress={() => handleConnect(server)}
                    disabled={toggleServerMutation.isPending}
                    style={({ pressed }) => [
                      styles.actionButton,
                      { backgroundColor: pressed ? theme.backgroundTertiary : theme.backgroundSecondary }
                    ]}
                  >
                    <Feather 
                      name={server.enabled ? "toggle-right" : "toggle-left"} 
                      size={18} 
                      color={server.enabled ? theme.localIndicator : theme.textSecondary} 
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => handleRemove(server)}
                    style={({ pressed }) => [
                      styles.actionButton,
                      { backgroundColor: pressed ? theme.destructive + "20" : theme.backgroundSecondary }
                    ]}
                  >
                    <Feather name="trash-2" size={18} color={theme.destructive} />
                  </Pressable>
                </View>
              </View>
            </View>
          ))
        )}
      </Card>

      <Card elevation={1} style={styles.section}>
        <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
          POPULAR MCP SERVERS
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textTertiary, marginBottom: Spacing.md }}>
          These require running the MCP server locally on your computer
        </ThemedText>

        {POPULAR_MCP_SERVERS.map((server, index) => (
          <View key={server.name}>
            {index > 0 ? (
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
            ) : null}
            <View style={styles.popularRow}>
              <View style={[styles.popularIcon, { backgroundColor: theme.infoText + "20" }]}>
                <Feather name="server" size={18} color={theme.infoText} />
              </View>
              <View style={styles.popularInfo}>
                <ThemedText type="body" style={{ fontWeight: "500" }}>
                  {server.name}
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  {server.description}
                </ThemedText>
              </View>
              <Pressable
                onPress={async () => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  await addServerMutation.mutateAsync({ 
                    name: server.name, 
                    url: server.url, 
                    description: server.description 
                  });
                }}
                style={({ pressed }) => [
                  styles.addServerButton,
                  { backgroundColor: pressed ? theme.primaryAccent + "40" : theme.primaryAccent + "20" }
                ]}
              >
                <Feather name="plus" size={16} color={theme.primaryAccent} />
              </Pressable>
            </View>
          </View>
        ))}
      </Card>

      <Card elevation={0} style={StyleSheet.flatten([styles.infoCard, { backgroundColor: theme.infoBackground }])}>
        <Feather name="info" size={16} color={theme.infoText} />
        <View style={{ flex: 1, marginLeft: Spacing.sm }}>
          <ThemedText type="small" style={{ color: theme.infoText }}>
            MCP (Model Context Protocol) allows Jarvis to connect to external tools and services.
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.infoText, marginTop: Spacing.xs }}>
            Learn more at modelcontextprotocol.io
          </ThemedText>
        </View>
      </Card>

      <Modal
        visible={showAddModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.backgroundPrimary }]}>
            <ThemedText type="h4" style={{ marginBottom: Spacing.lg }}>
              Add MCP Server
            </ThemedText>

            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.xs }}>
              Server Name
            </ThemedText>
            <TextInput
              value={newServerName}
              onChangeText={setNewServerName}
              placeholder="My MCP Server"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, { 
                backgroundColor: theme.backgroundSecondary, 
                color: theme.textPrimary,
                borderColor: theme.divider
              }]}
            />

            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.xs, marginTop: Spacing.md }}>
              WebSocket URL
            </ThemedText>
            <TextInput
              value={newServerUrl}
              onChangeText={setNewServerUrl}
              placeholder="ws://localhost:3001/mcp"
              placeholderTextColor={theme.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { 
                backgroundColor: theme.backgroundSecondary, 
                color: theme.textPrimary,
                borderColor: theme.divider
              }]}
            />

            <View style={styles.modalButtons}>
              <Pressable
                onPress={() => setShowAddModal(false)}
                style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary, flex: 1 }]}
              >
                <ThemedText type="body" style={{ fontWeight: "600" }}>Cancel</ThemedText>
              </Pressable>
              <View style={{ width: Spacing.md }} />
              <Pressable
                onPress={handleAddServer}
                style={[styles.modalButton, { backgroundColor: theme.primaryAccent, flex: 1 }]}
              >
                <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "600" }}>Add Server</ThemedText>
              </Pressable>
            </View>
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
    paddingHorizontal: Spacing.screenPadding,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  section: {
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  sectionLabel: {
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  serverRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  serverInfo: {
    flex: 1,
  },
  serverHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  serverActions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  popularRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  popularIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  popularInfo: {
    flex: 1,
  },
  addServerButton: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.screenPadding,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
  },
  input: {
    height: 48,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 16,
  },
  modalButtons: {
    flexDirection: "row",
    marginTop: Spacing.xl,
  },
  modalButton: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
