import React, { useState, useEffect } from "react";
import { View, StyleSheet, Pressable, ScrollView, ActivityIndicator, Linking, Platform, TextInput, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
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

export default function SubscriptionScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user, credits, refreshCredits } = useAuth();
  const [isLoading, setIsLoading] = useState<string | null>(null);
  const [visitorId, setVisitorId] = useState<string>("");

  const [cryptoPaymentId, setCryptoPaymentId] = useState<string | null>(null);
  const [cryptoAmountEth, setCryptoAmountEth] = useState<string>("");
  const [cryptoCredits, setCryptoCredits] = useState<number>(0);
  const [showCryptoVerify, setShowCryptoVerify] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [cryptoWalletAddress, setCryptoWalletAddress] = useState("");
  const [cryptoStatus, setCryptoStatus] = useState<string>("");

  useEffect(() => {
    const id = `visitor_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    setVisitorId(id);
  }, []);

  const openCheckoutUrl = async (url: string) => {
    if (Platform.OS === "web") {
      window.location.href = url;
    } else {
      try {
        await WebBrowser.openBrowserAsync(url, {
          dismissButtonStyle: "done",
          presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
        });
        refreshCredits();
      } catch {
        await Linking.openURL(url);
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
    setCryptoStatus("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const response = await fetch(new URL("/api/crypto/create-payment", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id, credits: packCredits }),
      });

      const data = await response.json();

      if (!response.ok) {
        setCryptoStatus(data.error || "Failed to create payment");
        return;
      }

      setCryptoPaymentId(data.paymentId);
      setCryptoAmountEth(data.amountEth);
      setCryptoCredits(packCredits);
      setCryptoWalletAddress(data.walletAddress);
      setTxHash("");

      const metamaskUrl = `https://metamask.app.link/send/${data.walletAddress}@1?value=${data.amountWei}`;

      try {
        const supported = await Linking.canOpenURL(metamaskUrl);
        if (supported) {
          await Linking.openURL(metamaskUrl);
        } else {
          await Linking.openURL(metamaskUrl);
        }
      } catch (linkError) {
        setCryptoStatus("Could not open MetaMask. Make sure it is installed.");
      }

      setShowCryptoVerify(true);
    } catch (error) {
      console.error("Crypto payment error:", error);
      setCryptoStatus("Failed to initiate crypto payment");
    } finally {
      setIsLoading(null);
    }
  };

  const handleVerifyPayment = async () => {
    if (!cryptoPaymentId) return;
    if (!txHash.trim()) {
      setCryptoStatus("Please enter your transaction hash");
      return;
    }

    setIsVerifying(true);
    setCryptoStatus("");

    try {
      const response = await fetch(new URL("/api/crypto/verify-payment", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: cryptoPaymentId, txHash: txHash.trim() }),
      });

      if (response.status === 202) {
        setCryptoStatus("Transaction still processing, try again in a minute");
        return;
      }

      const data = await response.json();

      if (response.ok) {
        setCryptoStatus("Payment confirmed! Credits added.");
        setShowCryptoVerify(false);
        setCryptoPaymentId(null);
        setTxHash("");
        await refreshCredits();
      } else {
        setCryptoStatus(data.error || "Verification failed");
      }
    } catch (error) {
      console.error("Verify error:", error);
      setCryptoStatus("Failed to verify payment");
    } finally {
      setIsVerifying(false);
    }
  };

  const currentTier = credits?.subscriptionTier || "free";
  const currentCredits = credits ? parseFloat(credits.credits) : 0;

  return (
    <ScrollView 
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[styles.content, { paddingTop: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }]}
    >
      <View style={styles.balanceSection}>
        <ThemedText style={[styles.balanceLabel, { color: theme.textTertiary }]}>current balance</ThemedText>
        <ThemedText style={[styles.balance, { color: theme.text }]}>{currentCredits.toFixed(1)} credits</ThemedText>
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
      <ThemedText style={[styles.subtitle, { color: theme.textTertiary }]}>one-time purchase, never expires</ThemedText>

      {CREDIT_PACKS.map((pack) => (
        <Pressable
          key={pack.credits}
          style={styles.packRow}
          onPress={() => handleBuyCredits(pack.credits)}
          disabled={isLoading !== null}
        >
          <ThemedText style={[styles.packCredits, { color: theme.text }]}>
            {pack.credits.toLocaleString()} credits
          </ThemedText>
          {isLoading === `credits_${pack.credits}` ? (
            <ActivityIndicator size="small" color={theme.text} />
          ) : (
            <ThemedText style={[styles.packPrice, { color: theme.textSecondary }]}>
              {displayPrice(pack.price, pack.appStorePrice)}
            </ThemedText>
          )}
        </Pressable>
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
                style={[styles.cryptoButton, { backgroundColor: "#F6851B" }]}
                onPress={() => handleCryptoPurchase(pack.credits, pack.price)}
                disabled={isLoading !== null}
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

      {showCryptoVerify ? (
        <View style={[styles.verifySection, { borderColor: theme.border }]}>
          <ThemedText style={[styles.verifyTitle, { color: theme.text }]}>
            Verify Payment ({cryptoCredits.toLocaleString()} credits)
          </ThemedText>
          <ThemedText style={[styles.verifySubtitle, { color: theme.textTertiary }]}>
            {cryptoAmountEth} ETH to {cryptoWalletAddress.slice(0, 6)}...{cryptoWalletAddress.slice(-4)}
          </ThemedText>
          <TextInput
            style={[styles.txInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
            placeholder="paste transaction hash (0x...)"
            placeholderTextColor={theme.textTertiary}
            value={txHash}
            onChangeText={setTxHash}
            autoCapitalize="none"
            autoCorrect={false}
            testID="input-tx-hash"
          />
          <Pressable
            style={[styles.verifyButton, { backgroundColor: "#F6851B" }]}
            onPress={handleVerifyPayment}
            disabled={isVerifying}
            testID="button-verify-payment"
          >
            {isVerifying ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <ThemedText style={styles.cryptoButtonText}>Verify Payment</ThemedText>
            )}
          </Pressable>
          {isVerifying ? (
            <ThemedText style={[styles.verifyStatus, { color: theme.textTertiary }]}>
              waiting for confirmation...
            </ThemedText>
          ) : null}
        </View>
      ) : null}

      {cryptoStatus.length > 0 ? (
        <ThemedText style={[styles.cryptoStatusText, { color: cryptoStatus.includes("confirmed") ? "#4CAF50" : theme.textSecondary }]}>
          {cryptoStatus}
        </ThemedText>
      ) : null}

      <ThemedText style={[styles.cryptoNote, { color: theme.textTertiary }]}>
        send eth to the wallet address shown. after sending, paste your transaction hash above to verify.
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
  verifySection: {
    marginTop: Spacing.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderRadius: 12,
  },
  verifyTitle: {
    fontSize: 15,
    fontWeight: "500",
    marginBottom: Spacing.xs,
  },
  verifySubtitle: {
    fontSize: 12,
    marginBottom: Spacing.md,
  },
  txInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 14,
    marginBottom: Spacing.md,
  },
  verifyButton: {
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    alignItems: "center",
  },
  verifyStatus: {
    fontSize: 12,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  cryptoStatusText: {
    fontSize: 13,
    textAlign: "center",
    marginTop: Spacing.md,
  },
  cryptoNote: {
    fontSize: 11,
    textAlign: "center",
    marginTop: Spacing.lg,
    lineHeight: 16,
  },
});
