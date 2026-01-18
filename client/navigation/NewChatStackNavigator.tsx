import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import NewChatScreen from "@/screens/NewChatScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type NewChatStackParamList = {
  NewChat: undefined;
};

const Stack = createNativeStackNavigator<NewChatStackParamList>();

export default function NewChatStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="NewChat"
        component={NewChatScreen}
        options={{
          headerShown: false,
        }}
      />
    </Stack.Navigator>
  );
}
