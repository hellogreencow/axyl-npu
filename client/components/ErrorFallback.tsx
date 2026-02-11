import React from "react";
import { reloadAppAsync } from "expo";
import {
  StyleSheet,
  View,
  Pressable,
  ScrollView,
  Text,
  useColorScheme,
} from "react-native";
import { Spacing, BorderRadius } from "@/constants/theme";

export type ErrorFallbackProps = {
  error: Error;
  resetError: () => void;
};

const lightColors = {
  background: "#ffffff",
  backgroundDefault: "#f5f5f5",
  text: "#000000",
  link: "#007AFF",
  buttonText: "#ffffff",
};

const darkColors = {
  background: "#000000",
  backgroundDefault: "#1c1c1e",
  text: "#ffffff",
  link: "#0A84FF",
  buttonText: "#ffffff",
};

export function ErrorFallback({ error, resetError }: ErrorFallbackProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? darkColors : lightColors;

  const handleRestart = async () => {
    try {
      await reloadAppAsync();
    } catch (restartError) {
      console.error("Failed to restart app:", restartError);
      resetError();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>
          Axyl hit a snag
        </Text>

        <Text style={[styles.message, { color: colors.text }]}>
          Something unexpected happened. Tap below to restart.
        </Text>

        {__DEV__ ? (
          <ScrollView style={styles.devErrorScroll} contentContainerStyle={styles.devErrorContent}>
            <View style={[styles.errorContainer, { backgroundColor: colors.backgroundDefault }]}>
              <Text style={[styles.errorText, { color: colors.text }]} selectable>
                {error.message}
              </Text>
            </View>
          </ScrollView>
        ) : null}

        <Pressable
          onPress={handleRestart}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: colors.link,
              opacity: pressed ? 0.9 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          <Text style={[styles.buttonText, { color: colors.buttonText }]}>
            Restart Axyl
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing["2xl"],
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.lg,
    width: "100%",
    maxWidth: 600,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 40,
  },
  message: {
    fontSize: 16,
    textAlign: "center",
    opacity: 0.7,
    lineHeight: 24,
  },
  button: {
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing["2xl"],
    minWidth: 200,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonText: {
    fontWeight: "600",
    textAlign: "center",
    fontSize: 16,
  },
  devErrorScroll: {
    maxHeight: 200,
    width: "100%",
  },
  devErrorContent: {
    padding: 0,
  },
  errorContainer: {
    width: "100%",
    borderRadius: BorderRadius.md,
    overflow: "hidden",
    padding: Spacing.lg,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 18,
    width: "100%",
    fontFamily: "monospace",
  },
});
