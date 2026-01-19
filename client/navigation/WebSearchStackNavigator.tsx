import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { BlurView } from "expo-blur";
import { StyleSheet, Platform } from "react-native";

import WebSearchScreen from "@/screens/WebSearchScreen";
import { useTheme } from "@/hooks/useTheme";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type WebSearchStackParamList = {
  WebSearch: undefined;
};

const Stack = createNativeStackNavigator<WebSearchStackParamList>();

export default function WebSearchStackNavigator() {
  const { isDark } = useTheme();
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="WebSearch"
        component={WebSearchScreen}
        options={{
          headerTitle: "Search",
          headerBackground: () =>
            Platform.OS === "ios" ? (
              <BlurView
                intensity={100}
                tint={isDark ? "dark" : "light"}
                style={StyleSheet.absoluteFill}
              />
            ) : null,
        }}
      />
    </Stack.Navigator>
  );
}
