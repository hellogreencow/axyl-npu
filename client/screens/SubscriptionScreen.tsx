import React, { useState, useEffect, useRef, useCallback } from "react";
import { View, StyleSheet, Pressable, ScrollView, ActivityIndicator, Linking, Platform, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { useStripe } from "@stripe/stripe-react-native";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

const isIOS = Platform.OS === "ios";

const TIERS = [
  { name: "free", displayName: "Axyl Free", price: 0, appStorePrice: 0, credits: 50, features: ["50 credits/month", "all chat models", "basic images"] },
  { name: "pro", displayName: "Axyl Pro", price: 9.99, appStorePrice: 14.99, credits: 1000, features: ["1,000 credits/month", "all image models", "priority support"] },
  { name: "power", displayName: "Axyl Power", price: 19.99, appStorePrice: 29.99, credits: 3000, features: ["3,000 credits/month", "mcp servers", "unlimited chats"] },
  { name: "creator", displayName: "Axyl Creator", price: 49.99, appStorePrice: 74.99, credits: 10000, features: ["10,000 credits/month", "video generation", "commercial license"] },
];

const CREDIT_PACKS = [
  { credits: 100, price: 1.99, appStorePrice: 2.99 },
  { credits: 500, price: 7.99, appStorePrice: 11.99 },
  { credits: 1000, price: 14.99, appStorePrice: 19.99 },
  { credits: 5000, price: 49.99, appStorePrice: 74.99 },
];

function displayPrice(directPrice: number, appStorePrice: number): string {
  if (directPrice === 0) return "free";
  return isIOS ? `$${appStorePrice}` : `$${directPrice}`;
}

const ETH_RATE = 2500;
const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000;

export default function SubscriptionScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user, credits, refreshCredits } = useAuth();
  const [isLoading, setIsLoading] = useState<string | null>(null);
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  const visitorId = user?.id || "";

  const [cryptoPaymentId, setCryptoPaymentId] = useState<number | null>(null);
  const [cryptoAmountEth, setCryptoAmountEth] = useState<string>("");
  const [cryptoCredits, setCryptoCredits] = useState<number>(0);
  const [cryptoWalletAddress, setCryptoWalletAddress] = useState("");
  const [cryptoPolling, setCryptoPolling] = useState(false);
  const [cryptoPollStatus, setCryptoPollStatus] = useState<'waiting' | 'confirming' | 'success' | 'failed' | null>(null);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (pollTimeoutRef.current) clearTimeout(pollTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    refreshCredits();
  }, []);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  }, []);

  const cancelCryptoPayment = useCallback(() => {
    stopPolling();
    setCryptoPolling(false);
    setCryptoPollStatus(null);
    setCryptoPaymentId(null);
    setCryptoAmountEth("");
    setCryptoCredits(0);
    setCryptoWalletAddress("");
  }, [stopPolling]);

  const startPolling = useCallback((paymentId: number) => {
    stopPolling();

    pollIntervalRef.current = setInterval(async () => {
      try {
        const response = await fetch(
          new URL(`/api/crypto/check-payment/${paymentId}`, getApiUrl()).toString()
        );
        const data = await response.json();

        if (data.status === "verified") {
          stopPolling();
          setCryptoPollStatus("success");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          await refreshCredits();
          setTimeout(() => {
            cancelCryptoPayment();
          }, 3000);
        }
      } catch (error) {
        console.error("Poll error:", error);
      }
    }, POLL_INTERVAL_MS);

    pollTimeoutRef.current = setTimeout(() => {
      stopPolling();
      setCryptoPollStatus("failed");
      Alert.alert("Payment Timeout", "We could not detect your payment within 10 minutes. If you sent ETH, please contact support.");
    }, POLL_TIMEOUT_MS);
  }, [stopPolling, cancelCryptoPayment, refreshCredits]);

  const openCheckoutUrl = async (url: string) => {
    if (Platform.OS === "web") {
      window.location.href = url;
    } else {
      try {
        await Linking.openURL(url);
        setTimeout(() => refreshCredits(), 3000);
      } catch {
        try {
          await WebBrowser.openBrowserAsync(url, {
            dismissButtonStyle: "done",
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
          });
          refreshCredits();
        } catch {
          Alert.alert("Error", "Could not open the payment page. Please try again.");
        }
      }
    }
  };

  const handleSubscribe = async (tierName: string) => {
    if (tierName === "free") return;
    
    setIsLoading(tierName);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/stripe/create-checkout-session", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          tier: tierName,
          visitorId,
          successUrl: `${getApiUrl()}/subscription/success`,
          cancelUrl: `${getApiUrl()}/subscription/cancel`,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error("Checkout error:", data.error);
        Alert.alert("Error", data.error || "Could not start checkout. Please try again.");
        return;
      }

      if (data.url) {
        await openCheckoutUrl(data.url);
      } else {
        Alert.alert("Error", "No checkout link received. Please try again.");
      }
    } catch (error) {
      console.error("Subscription error:", error);
      Alert.alert("Connection Error", "Could not reach the server. Please check your connection and try again.");
    } finally {
      setIsLoading(null);
    }
  };

  const handleBuyCredits = async (credits: number) => {
    setIsLoading(`credits_${credits}`);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/stripe/buy-credits", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          credits,
          visitorId,
          successUrl: `${getApiUrl()}/credits/success`,
          cancelUrl: `${getApiUrl()}/credits/cancel`,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        Alert.alert("Error", data.error || "Could not start checkout. Please try again.");
        return;
      }

      if (data.url) {
        await openCheckoutUrl(data.url);
      } else {
        Alert.alert("Error", "No checkout link received. Please try again.");
      }
    } catch (error) {
      console.error("Credits error:", error);
      Alert.alert("Connection Error", "Could not reach the server. Please check your connection and try again.");
    } finally {
      setIsLoading(null);
    }
  };

  const handleBuyCreditsInApp = async (packCredits: number) => {
    setIsLoading(`inapp_${packCredits}`);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/stripe/create-payment-sheet", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credits: packCredits, visitorId }),
      });

      const data = await response.json();

      if (!response.ok) {
        Alert.alert("Error", data.error || "Could not initialize payment.");
        return;
      }

      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: "Axyl",
        customerId: data.customer,
        customerEphemeralKeySecret: data.ephemeralKey,
        paymentIntentClientSecret: data.paymentIntent,
        defaultBillingDetails: { name: user?.username || "" },
      });

      if (initError) {
        Alert.alert("Error", initError.message);
        return;
      }

      const { error: presentError } = await presentPaymentSheet();

      if (presentError) {
        if (presentError.code !== "Canceled") {
          Alert.alert("Payment Failed", presentError.message);
        }
        return;
      }

      const confirmResponse = await fetch(new URL("/api/stripe/confirm-payment-sheet", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          paymentIntentId: data.paymentIntent.split('_secret_')[0],
          visitorId,
        }),
      });

      const confirmData = await confirmResponse.json();

      if (confirmResponse.ok && confirmData.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Success", `${packCredits.toLocaleString()} credits added to your account!`);
        await refreshCredits();
      } else {
        Alert.alert("Warning", "Payment processed but credits may take a moment to appear. Pull to refresh.");
        await refreshCredits();
      }
    } catch (error) {
      console.error("In-app payment error:", error);
      Alert.alert("Error", "Payment failed. Please try again.");
    } finally {
      setIsLoading(null);
    }
  };

  const handleManageSubscription = async () => {
    setIsLoading("manage");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/stripe/create-portal-session", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          visitorId,
          returnUrl: `${getApiUrl()}/settings`,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        Alert.alert("Error", data.error || "Could not open subscription portal.");
        return;
      }

      if (data.url) {
        await openCheckoutUrl(data.url);
      } else {
        Alert.alert("Error", "No portal link received. Please try again.");
      }
    } catch (error) {
      console.error("Portal error:", error);
      Alert.alert("Connection Error", "Could not reach the server. Please check your connection and try again.");
    } finally {
      setIsLoading(null);
    }
  };

  const handleCryptoPurchase = async (packCredits: number, packPrice: number) => {
    setIsLoading(`crypto_${packCredits}`);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/crypto/create-payment", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id, credits: packCredits }),
      });

      const data = await response.json();

      if (!response.ok) {
        Alert.alert("Error", data.error || "Failed to create payment");
        return;
      }

      setCryptoPaymentId(data.paymentId);
      setCryptoAmountEth(data.amountEth);
      setCryptoCredits(packCredits);
      setCryptoWalletAddress(data.walletAddress);
      setCryptoPolling(true);
      setCryptoPollStatus("waiting");

      const metamaskUrl = `https://metamask.app.link/send/${data.walletAddress}@1?value=${data.amountWei}`;

      try {
        await Linking.openURL(metamaskUrl);
      } catch (linkError) {
        Alert.alert(
          "MetaMask Not Found",
          `Please send ${data.amountEth} ETH to:\n\n${data.walletAddress}\n\nThe app will automatically detect your payment.`
        );
      }

      startPolling(data.paymentId);
    } catch (error) {
      console.error("Crypto payment error:", error);
      Alert.alert("Error", "Failed to initiate crypto payment");
      setCryptoPolling(false);
      setCryptoPollStatus(null);
    } finally {
      setIsLoading(null);
    }
  };

  const currentTier = credits?.subscriptionTier || "free";
  const isUnlimited = currentTier === "unlimited";
  const currentCredits = credits ? parseFloat(credits.credits) : 0;

  return (
    <ScrollView 
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[styles.content, { paddingTop: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }]}
    >
      <View style={styles.balanceSection}>
        <ThemedText style={[styles.balanceLabel, { color: theme.textTertiary }]}>current balance</ThemedText>
        <ThemedText style={[styles.balance, { color: theme.text }]}>
          {isUnlimited ? "unlimited" : `${currentCredits.toFixed(1)} credits`}
        </ThemedText>
        <ThemedText style={[styles.tierLabel, { color: theme.textSecondary }]}>{currentTier} tier</ThemedText>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <ThemedText style={[styles.sectionTitle, { color: theme.textTertiary }]}>plans</ThemedText>
      
      {TIERS.map((tier) => (
        <View key={tier.name} style={styles.tierRow}>
          <View style={styles.tierInfo}>
            <View style={styles.tierHeader}>
              <ThemedText style={[styles.tierName, { color: currentTier === tier.name ? theme.primaryAccent : theme.text }]}>
                {tier.displayName}
              </ThemedText>
              {tier.price > 0 ? (
                <ThemedText style={[styles.tierPrice, { color: theme.textSecondary }]}>
                  {displayPrice(tier.price, tier.appStorePrice)}/mo
                </ThemedText>
              ) : null}
            </View>
            <ThemedText style={[styles.tierCredits, { color: theme.textTertiary }]}>
              {tier.credits.toLocaleString()} credits/month
            </ThemedText>
          </View>
          
          {currentTier === tier.name ? (
            <ThemedText style={[styles.currentLabel, { color: theme.primaryAccent }]}>current</ThemedText>
          ) : tier.price > 0 ? (
            <Pressable onPress={() => handleSubscribe(tier.name)} disabled={isLoading !== null}>
              {isLoading === tier.name ? (
                <ActivityIndicator size="small" color={theme.text} />
              ) : (
                <ThemedText style={[styles.upgradeText, { color: theme.text }]}>
                  {TIERS.findIndex(t => t.name === currentTier) < TIERS.findIndex(t => t.name === tier.name) ? "upgrade" : "switch"}
                </ThemedText>
              )}
            </Pressable>
          ) : null}
        </View>
      ))}

      {currentTier !== "free" ? (
        <Pressable style={styles.manageButton} onPress={handleManageSubscription} disabled={isLoading !== null}>
          {isLoading === "manage" ? (
            <ActivityIndicator size="small" color={theme.textSecondary} />
          ) : (
            <ThemedText style={[styles.manageText, { color: theme.textSecondary }]}>manage subscription</ThemedText>
          )}
        </Pressable>
      ) : null}

      <View style={[styles.divider, { backgroundColor: theme.border, marginTop: Spacing['2xl'] }]} />

      <ThemedText style={[styles.sectionTitle, { color: theme.textTertiary }]}>buy more credits</ThemedText>
      <ThemedText style={[styles.subtitle, { color: theme.textTertiary }]}>one-time purchase, never expires. pay in-app or via stripe</ThemedText>

      {CREDIT_PACKS.map((pack) => (
        <View key={pack.credits} style={styles.packRow}>
          <View style={styles.packInfo}>
            <ThemedText style={[styles.packCredits, { color: theme.text }]}>
              {pack.credits.toLocaleString()} credits
            </ThemedText>
            <ThemedText style={[styles.packPriceLabel, { color: theme.textTertiary }]}>
              {displayPrice(pack.price, pack.appStorePrice)}
            </ThemedText>
          </View>
          <View style={styles.packActions}>
            <Pressable
              style={[styles.payButton, { backgroundColor: theme.primaryAccent }]}
              onPress={() => handleBuyCreditsInApp(pack.credits)}
              disabled={isLoading !== null}
              testID={`button-inapp-${pack.credits}`}
            >
              {isLoading === `inapp_${pack.credits}` ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <ThemedText style={styles.payButtonText}>pay in-app</ThemedText>
              )}
            </Pressable>
            <Pressable
              style={[styles.stripeButton, { borderColor: theme.border }]}
              onPress={() => handleBuyCredits(pack.credits)}
              disabled={isLoading !== null}
              testID={`button-stripe-${pack.credits}`}
            >
              {isLoading === `credits_${pack.credits}` ? (
                <ActivityIndicator size="small" color={theme.text} />
              ) : (
                <ThemedText style={[styles.stripeButtonText, { color: theme.textSecondary }]}>stripe</ThemedText>
              )}
            </Pressable>
          </View>
        </View>
      ))}

      <View style={[styles.divider, { backgroundColor: theme.border, marginTop: Spacing['2xl'] }]} />

      <ThemedText style={[styles.sectionTitle, { color: theme.textTertiary }]}>or pay with crypto</ThemedText>
      <ThemedText style={[styles.subtitle, { color: theme.textTertiary }]}>send eth via metamask</ThemedText>

      {CREDIT_PACKS.map((pack) => {
        const ethPrice = (pack.price / ETH_RATE).toFixed(6);
        return (
          <View key={`crypto_${pack.credits}`} style={styles.cryptoPackRow}>
            <ThemedText style={[styles.packCredits, { color: theme.text }]}>
              {pack.credits.toLocaleString()} credits
            </ThemedText>
            <View style={styles.cryptoPackRight}>
              <ThemedText style={[styles.ethPrice, { color: theme.textSecondary }]}>
                {ethPrice} ETH
              </ThemedText>
              <Pressable
                style={[styles.cryptoButton, { backgroundColor: "#F6851B", opacity: cryptoPolling ? 0.5 : 1 }]}
                onPress={() => handleCryptoPurchase(pack.credits, pack.price)}
                disabled={isLoading !== null || cryptoPolling}
                testID={`button-crypto-${pack.credits}`}
              >
                {isLoading === `crypto_${pack.credits}` ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <ThemedText style={styles.cryptoButtonText}>Pay with ETH</ThemedText>
                )}
              </Pressable>
            </View>
          </View>
        );
      })}

      {cryptoPolling && cryptoPollStatus === "success" ? (
        <View style={[styles.cryptoSuccessCard, { borderColor: "#4CAF50" }]}>
          <View style={styles.cryptoStatusRow}>
            <Feather name="check-circle" size={20} color="#4CAF50" />
            <ThemedText style={[styles.cryptoStatusTitle, { color: "#4CAF50" }]}>
              Payment confirmed!
            </ThemedText>
          </View>
          <ThemedText style={[styles.cryptoStatusDetail, { color: theme.textSecondary }]}>
            {cryptoCredits.toLocaleString()} credits added
          </ThemedText>
        </View>
      ) : cryptoPolling ? (
        <View style={[styles.cryptoStatusCard, { borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}>
          <View style={styles.cryptoStatusRow}>
            <ActivityIndicator size="small" color="#F6851B" />
            <ThemedText style={[styles.cryptoStatusTitle, { color: theme.text }]}>
              {cryptoPollStatus === "confirming" ? "Confirming transaction..." : "Waiting for payment"}
            </ThemedText>
          </View>
          <ThemedText style={[styles.cryptoStatusDetail, { color: theme.textTertiary }]}>
            Sending {cryptoAmountEth} ETH
          </ThemedText>
          <ThemedText style={[styles.cryptoStatusDetail, { color: theme.textTertiary }]}>
            to {cryptoWalletAddress.slice(0, 6)}...{cryptoWalletAddress.slice(-4)}
          </ThemedText>
          <Pressable
            style={[styles.cancelButton, { borderColor: theme.border }]}
            onPress={cancelCryptoPayment}
            testID="button-cancel-crypto"
          >
            <ThemedText style={[styles.cancelButtonText, { color: theme.textSecondary }]}>Cancel</ThemedText>
          </Pressable>
        </View>
      ) : null}

      <ThemedText style={[styles.cryptoNote, { color: theme.textTertiary }]}>
        payment is automatically detected after sending eth.
      </ThemedText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.xl,
  },
  balanceSection: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
  },
  balanceLabel: {
    fontSize: 12,
    marginBottom: Spacing.xs,
  },
  balance: {
    fontSize: 42,
    fontWeight: "200",
    letterSpacing: -1,
    lineHeight: 52,
    includeFontPadding: false,
  },
  tierLabel: {
    fontSize: 14,
    marginTop: Spacing.xs,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.lg,
  },
  sectionTitle: {
    fontSize: 12,
    marginBottom: Spacing.lg,
  },
  subtitle: {
    fontSize: 12,
    marginTop: -Spacing.md,
    marginBottom: Spacing.lg,
  },
  tierRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  tierInfo: {
    flex: 1,
  },
  tierHeader: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  tierName: {
    fontSize: 16,
    fontWeight: "500",
    marginRight: Spacing.sm,
  },
  tierPrice: {
    fontSize: 14,
  },
  tierCredits: {
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  currentLabel: {
    fontSize: 12,
  },
  upgradeText: {
    fontSize: 14,
  },
  manageButton: {
    marginTop: Spacing.lg,
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  manageText: {
    fontSize: 14,
  },
  packRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  packCredits: {
    fontSize: 16,
    lineHeight: 22,
  },
  packInfo: {
    flex: 1,
  },
  packPriceLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  packActions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  payButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    minWidth: 80,
    alignItems: "center",
  },
  payButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  stripeButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    minWidth: 60,
    alignItems: "center",
    borderWidth: 1,
  },
  stripeButtonText: {
    fontSize: 13,
    fontWeight: "500",
  },
  packPrice: {
    fontSize: 14,
  },
  cryptoPackRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  cryptoPackRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  ethPrice: {
    fontSize: 13,
  },
  cryptoButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    minWidth: 100,
    alignItems: "center",
  },
  cryptoButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  cryptoStatusCard: {
    marginTop: Spacing.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderRadius: 12,
  },
  cryptoStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  cryptoStatusTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  cryptoStatusDetail: {
    fontSize: 13,
    marginLeft: 28,
    lineHeight: 20,
  },
  cryptoSuccessCard: {
    marginTop: Spacing.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: "rgba(76, 175, 80, 0.08)",
  },
  cancelButton: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: "center",
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: "500",
  },
  cryptoNote: {
    fontSize: 11,
    textAlign: "center",
    marginTop: Spacing.lg,
    lineHeight: 16,
  },
});
