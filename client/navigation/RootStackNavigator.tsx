import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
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
  const { theme } = useTheme();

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
        headerBackVisible: true,
      }}
    >
      <Stack.Screen name="Main" component={MainChatScreen} />
      <Stack.Screen name="ChatHistory" component={ChatHistoryScreen} />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={({ navigation }) => ({
          headerShown: true,
          headerTitle: "Settings",
          headerLeft: () => (
            <HeaderButton onPress={() => navigation.goBack()}>
              <Feather name="arrow-left" size={22} color={theme.text} />
            </HeaderButton>
          ),
        })}
      />
      <Stack.Screen
        name="LocalModels"
        component={LocalModelsScreen}
        options={({ navigation }) => ({
          headerShown: true,
          headerTitle: "Local Models",
          headerLeft: () => (
            <HeaderButton onPress={() => navigation.goBack()}>
              <Feather name="arrow-left" size={22} color={theme.text} />
            </HeaderButton>
          ),
        })}
      />
      <Stack.Screen
        name="MCPServers"
        component={MCPServersScreen}
        options={({ navigation }) => ({
          headerShown: true,
          headerTitle: "MCP Servers",
          headerLeft: () => (
            <HeaderButton onPress={() => navigation.goBack()}>
              <Feather name="arrow-left" size={22} color={theme.text} />
            </HeaderButton>
          ),
        })}
      />
      <Stack.Screen
        name="Memory"
        component={MemoryScreen}
        options={({ navigation }) => ({
          headerShown: true,
          headerTitle: "Memory",
          headerLeft: () => (
            <HeaderButton onPress={() => navigation.goBack()}>
              <Feather name="arrow-left" size={22} color={theme.text} />
            </HeaderButton>
          ),
        })}
      />
      <Stack.Screen
        name="Subscription"
        component={SubscriptionScreen}
        options={({ navigation }) => ({
          headerShown: true,
          headerTitle: "Subscription",
          headerLeft: () => (
            <HeaderButton onPress={() => navigation.goBack()}>
              <Feather name="arrow-left" size={22} color={theme.text} />
            </HeaderButton>
          ),
        })}
      />
    </Stack.Navigator>
  );
}
