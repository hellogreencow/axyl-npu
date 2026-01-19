import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SettingsScreen from "@/screens/SettingsScreen";
import LocalModelsScreen from "@/screens/LocalModelsScreen";
import { PluginsScreen } from "@/screens/PluginsScreen";
import { MCPServersScreen } from "@/screens/MCPServersScreen";
import { MemoryScreen } from "@/screens/MemoryScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type SettingsStackParamList = {
  Settings: undefined;
  LocalModels: undefined;
  Plugins: undefined;
  MCPServers: undefined;
  Memory: undefined;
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
        name="MCPServers"
        component={MCPServersScreen}
        options={{
          headerTitle: "MCP Servers",
        }}
      />
      <Stack.Screen
        name="Memory"
        component={MemoryScreen}
        options={{
          headerTitle: "Memory",
        }}
      />
    </Stack.Navigator>
  );
}
