import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SettingsScreen from "@/screens/SettingsScreen";
import LocalModelsScreen from "@/screens/LocalModelsScreen";
import { PluginsScreen } from "@/screens/PluginsScreen";
import { AIToolsScreen } from "@/screens/AIToolsScreen";
import { MemoryScreen } from "@/screens/MemoryScreen";
import { KnowledgeGraphScreen } from "@/screens/KnowledgeGraphScreen";
import SystemPromptScreen from "@/screens/SystemPromptScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type SettingsStackParamList = {
  Settings: undefined;
  LocalModels: undefined;
  Plugins: undefined;
  AITools: undefined;
  Memory: undefined;
  KnowledgeGraph: undefined;
  SystemPrompt: undefined;
};

const Stack = createNativeStackNavigator<SettingsStackParamList>();

export default function SettingsStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          headerTitle: "Settings",
        }}
      />
      <Stack.Screen
        name="LocalModels"
        component={LocalModelsScreen}
        options={{
          headerTitle: "Local Models",
        }}
      />
      <Stack.Screen
        name="Plugins"
        component={PluginsScreen}
        options={{
          headerTitle: "Plugins",
        }}
      />
      <Stack.Screen
        name="AITools"
        component={AIToolsScreen}
        options={{
          headerTitle: "AI Tools",
        }}
      />
      <Stack.Screen
        name="Memory"
        component={MemoryScreen}
        options={{
          headerTitle: "Memory",
        }}
      />
      <Stack.Screen
        name="KnowledgeGraph"
        component={KnowledgeGraphScreen}
        options={{
          headerTitle: "Knowledge Graph",
        }}
      />
      <Stack.Screen
        name="SystemPrompt"
        component={SystemPromptScreen}
        options={{
          headerTitle: "System Prompt",
        }}
      />
    </Stack.Navigator>
  );
}
