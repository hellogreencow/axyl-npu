import React from "react";
import { View, StyleSheet, Modal, Pressable } from "react-native";
import { BlurView } from "expo-blur";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface CreditsModalProps {
  visible: boolean;
  onClose: () => void;
  type: "out_of_credits" | "welcome_offer";
}

export function CreditsModal({ visible, onClose, type }: CreditsModalProps) {
  const { theme, isDark } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const handleViewPlans = () => {
    onClose();
    navigation.navigate("Subscription");
  };

  const title = type === "out_of_credits" ? "out of credits" : "welcome to Axyl";
  const subtitle = type === "out_of_credits" 
    ? "you've used all your credits for now"
    : "get started with a subscription";
  const description = type === "out_of_credits"
    ? "upgrade to continue chatting, or wait for your monthly credits to refresh."
    : "unlock unlimited AI conversations, image generation, and more.";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <BlurView intensity={isDark ? 40 : 20} style={styles.backdrop}>
        <Pressable style={styles.backdropPressable} onPress={onClose}>
          <View />
        </Pressable>
        
        <View style={[styles.modal, { backgroundColor: theme.backgroundSecondary }]}>
          <View style={styles.iconContainer}>
            <Feather 
              name={type === "out_of_credits" ? "alert-circle" : "zap"} 
              size={48} 
              color={theme.primaryAccent} 
            />
          </View>
          
          <ThemedText style={[styles.title, { color: theme.text }]}>
            {title}
          </ThemedText>
          
          <ThemedText style={[styles.subtitle, { color: theme.textSecondary }]}>
            {subtitle}
          </ThemedText>
          
          <ThemedText style={[styles.description, { color: theme.textTertiary }]}>
            {description}
          </ThemedText>

          <View style={styles.plans}>
            <View style={styles.planRow}>
              <Feather name="check" size={16} color={theme.primaryAccent} />
              <ThemedText style={[styles.planText, { color: theme.text }]}>
                pro - $9.99/mo - 500 credits
              </ThemedText>
            </View>
            <View style={styles.planRow}>
              <Feather name="check" size={16} color={theme.primaryAccent} />
              <ThemedText style={[styles.planText, { color: theme.text }]}>
                power - $24.99/mo - 2,000 credits
              </ThemedText>
            </View>
            <View style={styles.planRow}>
              <Feather name="check" size={16} color={theme.primaryAccent} />
              <ThemedText style={[styles.planText, { color: theme.text }]}>
                creator - $49.99/mo - 5,000 credits
              </ThemedText>
            </View>
          </View>

          <Pressable 
            style={[styles.button, { backgroundColor: theme.primaryAccent }]}
            onPress={handleViewPlans}
          >
            <ThemedText style={[styles.buttonText, { color: "#fff" }]}>
              view plans
            </ThemedText>
          </Pressable>

          <Pressable style={styles.closeButton} onPress={onClose}>
            <ThemedText style={[styles.closeText, { color: theme.textTertiary }]}>
              {type === "out_of_credits" ? "maybe later" : "skip for now"}
            </ThemedText>
          </Pressable>
        </View>
      </BlurView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  backdropPressable: {
    ...StyleSheet.absoluteFillObject,
  },
  modal: {
    width: "85%",
    maxWidth: 340,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: "center",
  },
  iconContainer: {
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    marginBottom: Spacing.xs,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  description: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: Spacing.lg,
    lineHeight: 20,
  },
  plans: {
    width: "100%",
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  planRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  planText: {
    fontSize: 14,
  },
  button: {
    width: "100%",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  closeButton: {
    paddingVertical: Spacing.sm,
  },
  closeText: {
    fontSize: 14,
  },
});
