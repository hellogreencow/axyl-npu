import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { BlurView } from "expo-blur";
import { StyleSheet, Platform } from "react-native";

import ImageGenerationScreen from "@/screens/ImageGenerationScreen";
import { useTheme } from "@/hooks/useTheme";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type ImageStackParamList = {
  ImageGeneration: undefined;
};

const Stack = createNativeStackNavigator<ImageStackParamList>();

export default function ImageStackNavigator() {
  const { theme, isDark } = useTheme();
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="ImageGeneration"
        component={ImageGenerationScreen}
        options={{
          headerTitle: "Create",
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
