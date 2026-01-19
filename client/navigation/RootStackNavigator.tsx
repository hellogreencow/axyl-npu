import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainChatScreen from "@/screens/MainChatScreen";
import LocalModelsScreen from "@/screens/LocalModelsScreen";
import { MCPServersScreen } from "@/screens/MCPServersScreen";
import SettingsScreen from "@/screens/SettingsScreen";

export type RootStackParamList = {
  Main: undefined;
  Settings: undefined;
  LocalModels: undefined;
  MCPServers: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="Main" component={MainChatScreen} />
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
    </Stack.Navigator>
  );
}
