import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { HeaderButton } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import MainChatScreen from "@/screens/MainChatScreen";
import ChatHistoryScreen from "@/screens/ChatHistoryScreen";
import LocalModelsScreen from "@/screens/LocalModelsScreen";
import { AIToolsScreen } from "@/screens/AIToolsScreen";
import { MemoryScreen } from "@/screens/MemoryScreen";
import SettingsScreen from "@/screens/SettingsScreen";
import SubscriptionScreen from "@/screens/SubscriptionScreen";
import { useTheme } from "@/hooks/useTheme";
import type { BlurEffectTypes } from "react-native-screens";

export type RootStackParamList = {
  Main: { conversationId?: number; newChat?: boolean } | undefined;
  ChatHistory: undefined;
  Settings: undefined;
  LocalModels: undefined;
  AITools: undefined;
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
        headerBackVisible: false,
      }}
    >
      <Stack.Screen 
        name="Main" 
        component={MainChatScreen}
        options={{
          headerShown: true,
          headerTransparent: true,
          headerBlurEffect: (isDark ? "dark" : "light") as BlurEffectTypes,
          headerStyle: {
            backgroundColor: 'transparent',
          },
          headerShadowVisible: false,
          headerTitle: "",
        }}
      />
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
        name="AITools"
        component={AIToolsScreen}
        options={({ navigation }) => ({
          headerShown: true,
          headerTitle: "AI Tools",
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
