import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import WebSearchScreen from "@/screens/WebSearchScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type WebSearchStackParamList = {
  WebSearch: undefined;
};

const Stack = createNativeStackNavigator<WebSearchStackParamList>();

export default function WebSearchStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="WebSearch"
        component={WebSearchScreen}
        options={{
          headerTitle: "Search",
          headerShadowVisible: false,
        }}
      />
    </Stack.Navigator>
  );
}
