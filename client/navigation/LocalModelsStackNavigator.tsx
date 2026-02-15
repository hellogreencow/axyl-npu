import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import LocalModelsScreen from "@/screens/LocalModelsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type LocalModelsStackParamList = {
  LocalModels: undefined;
};

const Stack = createNativeStackNavigator<LocalModelsStackParamList>();

export default function LocalModelsStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="LocalModels"
        component={LocalModelsScreen}
        options={{
          headerTitle: "Local AI",
        }}
      />
    </Stack.Navigator>
  );
}

