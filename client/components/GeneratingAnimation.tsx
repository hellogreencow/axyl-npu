import React, { useEffect } from "react";
import { View, StyleSheet, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  withDelay,
  Easing,
  interpolate,
  cancelAnimation,
} from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface GeneratingAnimationProps {
  type: "image" | "video";
  prompt?: string;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CONTAINER_SIZE = SCREEN_WIDTH - Spacing.lg * 2;

export function GeneratingAnimation({ type, prompt }: GeneratingAnimationProps) {
  const { theme } = useTheme();
  
  const pulse = useSharedValue(0);
  const shimmer = useSharedValue(0);
  const rotation = useSharedValue(0);
  const dots = useSharedValue(0);
  const wave1 = useSharedValue(0);
  const wave2 = useSharedValue(0);
  const wave3 = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );

    shimmer.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.linear }),
      -1,
      false
    );

    rotation.value = withRepeat(
      withTiming(360, { duration: 3000, easing: Easing.linear }),
      -1,
      false
    );

    dots.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 400 }),
        withTiming(2, { duration: 400 }),
        withTiming(3, { duration: 400 }),
        withTiming(0, { duration: 400 })
      ),
      -1,
      false
    );

    wave1.value = withRepeat(
      withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );

    wave2.value = withDelay(
      200,
      withRepeat(
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      )
    );

    wave3.value = withDelay(
      400,
      withRepeat(
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      )
    );

    return () => {
      cancelAnimation(pulse);
      cancelAnimation(shimmer);
      cancelAnimation(rotation);
      cancelAnimation(dots);
      cancelAnimation(wave1);
      cancelAnimation(wave2);
      cancelAnimation(wave3);
    };
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.6, 1]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.98, 1.02]) }],
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(shimmer.value, [0, 1], [-CONTAINER_SIZE, CONTAINER_SIZE]) }],
  }));

  const spinnerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const waveStyle1 = useAnimatedStyle(() => ({
    height: interpolate(wave1.value, [0, 1], [20, 40]),
    opacity: interpolate(wave1.value, [0, 0.5, 1], [0.3, 1, 0.3]),
  }));

  const waveStyle2 = useAnimatedStyle(() => ({
    height: interpolate(wave2.value, [0, 1], [25, 50]),
    opacity: interpolate(wave2.value, [0, 0.5, 1], [0.3, 1, 0.3]),
  }));

  const waveStyle3 = useAnimatedStyle(() => ({
    height: interpolate(wave3.value, [0, 1], [15, 35]),
    opacity: interpolate(wave3.value, [0, 0.5, 1], [0.3, 1, 0.3]),
  }));

  const icon = type === "video" ? "film" : "image";
  const title = type === "video" ? "Creating your video" : "Creating your image";
  const subtitle = type === "video" 
    ? "This may take up to 2 minutes" 
    : "Usually takes 10-30 seconds";

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      <View style={[styles.previewContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <View style={styles.shimmerContainer}>
          <Animated.View
            style={[
              styles.shimmer,
              { backgroundColor: theme.primaryAccent },
              shimmerStyle,
            ]}
          />
        </View>

        <View style={styles.centerContent}>
          <Animated.View style={[styles.spinnerRing, spinnerStyle]}>
            <View style={[styles.spinnerOuter, { borderColor: theme.border }]}>
              <View style={[styles.spinnerInner, { backgroundColor: theme.primaryAccent }]} />
            </View>
          </Animated.View>

          <View style={[styles.iconCircle, { backgroundColor: theme.backgroundDefault }]}>
            <Feather name={icon} size={32} color={theme.primaryAccent} />
          </View>

          <View style={styles.waveContainer}>
            <Animated.View style={[styles.wave, { backgroundColor: theme.primaryAccent }, waveStyle1]} />
            <Animated.View style={[styles.wave, { backgroundColor: theme.primaryAccent }, waveStyle2]} />
            <Animated.View style={[styles.wave, { backgroundColor: theme.primaryAccent }, waveStyle3]} />
            <Animated.View style={[styles.wave, { backgroundColor: theme.primaryAccent }, waveStyle2]} />
            <Animated.View style={[styles.wave, { backgroundColor: theme.primaryAccent }, waveStyle1]} />
          </View>
        </View>

        <View style={styles.cornerDots}>
          {[0, 1, 2, 3].map((i) => (
            <Animated.View
              key={i}
              style={[
                styles.cornerDot,
                {
                  backgroundColor: theme.primaryAccent,
                  top: i < 2 ? 12 : undefined,
                  bottom: i >= 2 ? 12 : undefined,
                  left: i % 2 === 0 ? 12 : undefined,
                  right: i % 2 === 1 ? 12 : undefined,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.textContainer}>
        <ThemedText type="h3" style={styles.title}>
          {title}
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
          {subtitle}
        </ThemedText>
        {prompt ? (
          <ThemedText 
            type="small" 
            style={{ color: theme.textTertiary, textAlign: "center", marginTop: Spacing.md }}
            numberOfLines={2}
          >
            "{prompt}"
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.progressContainer}>
        <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSecondary }]}>
          <Animated.View 
            style={[
              styles.progressBar,
              { backgroundColor: theme.primaryAccent },
              shimmerStyle,
            ]} 
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingVertical: Spacing["2xl"],
  },
  previewContainer: {
    width: CONTAINER_SIZE,
    aspectRatio: 1,
    borderRadius: BorderRadius.lg,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  shimmerContainer: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  shimmer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 100,
    opacity: 0.1,
    transform: [{ skewX: "-20deg" }],
  },
  centerContent: {
    alignItems: "center",
    justifyContent: "center",
  },
  spinnerRing: {
    position: "absolute",
    width: 120,
    height: 120,
  },
  spinnerOuter: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  spinnerInner: {
    position: "absolute",
    top: -4,
    left: 54,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  waveContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 50,
  },
  wave: {
    width: 4,
    borderRadius: 2,
  },
  cornerDots: {
    ...StyleSheet.absoluteFillObject,
  },
  cornerDot: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.5,
  },
  textContainer: {
    alignItems: "center",
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  title: {
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  progressContainer: {
    width: CONTAINER_SIZE * 0.6,
    marginTop: Spacing.xl,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    width: 60,
    borderRadius: 2,
  },
});
