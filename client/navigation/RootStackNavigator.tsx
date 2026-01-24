import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainChatScreen from "@/screens/MainChatScreen";
import ChatHistoryScreen from "@/screens/ChatHistoryScreen";
import LocalModelsScreen from "@/screens/LocalModelsScreen";
import { MCPServersScreen } from "@/screens/MCPServersScreen";
import { MemoryScreen } from "@/screens/MemoryScreen";
import SettingsScreen from "@/screens/SettingsScreen";
import SubscriptionScreen from "@/screens/SubscriptionScreen";
import { useTheme } from "@/hooks/useTheme";

export type RootStackParamList = {
  Main: { conversationId?: number; newChat?: boolean } | undefined;
  ChatHistory: undefined;
  Settings: undefined;
  LocalModels: undefined;
  MCPServers: undefined;
  Memory: undefined;
  Subscription: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const { theme, isDark } = useTheme();

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        headerStyle: {
          backgroundColor: theme.backgroundRoot,
        },
        headerTintColor: theme.text,
        headerTitleStyle: {
          color: theme.text,
        },
        headerShadowVisible: false,
        contentStyle: {
          backgroundColor: theme.backgroundRoot,
        },
      }}
    >
      <Stack.Screen name="Main" component={MainChatScreen} />
      <Stack.Screen name="ChatHistory" component={ChatHistoryScreen} />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ headerShown: true, headerTitle: "Settings" }}
      />
      <Stack.Screen
        name="LocalModels"
        component={LocalModelsScreen}
        options={{ headerShown: true, headerTitle: "Local Models" }}
      />
      <Stack.Screen
        name="MCPServers"
        component={MCPServersScreen}
        options={{ headerShown: true, headerTitle: "MCP Servers" }}
      />
      <Stack.Screen
        name="Memory"
        component={MemoryScreen}
        options={{ headerShown: true, headerTitle: "Memory" }}
      />
      <Stack.Screen
        name="Subscription"
        component={SubscriptionScreen}
        options={{ headerShown: true, headerTitle: "Subscription" }}
      />
    </Stack.Navigator>
  );
}
