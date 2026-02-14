import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  Pressable,
  Platform,
} from "react-native";
import Svg, {
  Circle,
  Line,
  Text as SvgText,
  G,
  Defs,
  RadialGradient,
  Stop,
  LinearGradient,
} from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
  runOnJS,
} from "react-native-reanimated";
import {
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface GraphNode {
  id: string;
  label: string;
  type: "user" | "category" | "memory" | "tag";
  size: number;
  color: string;
  category?: string;
  strength?: number;
}

interface GraphEdge {
  source: string;
  target: string;
  type: string;
}

interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: {
    totalMemories: number;
    categories: number;
    tags: number;
    connections: number;
  };
}

interface Node3D extends GraphNode {
  x: number;
  y: number;
  z: number;
}

interface ProjectedNode extends Node3D {
  px: number;
  py: number;
  scale: number;
  depthOpacity: number;
}

const FOCAL_LENGTH = 600;
const WORLD_RADIUS = 200;

function layout3D(data: GraphData): Node3D[] {
  if (!data.nodes.length) return [];

  const nodes: Node3D[] = [];
  const nodeMap = new Map<string, Node3D>();

  const userNode = data.nodes.find(n => n.type === "user");
  if (userNode) {
    const n3d: Node3D = { ...userNode, x: 0, y: 0, z: 0 };
    nodes.push(n3d);
    nodeMap.set(n3d.id, n3d);
  }

  const categoryNodes = data.nodes.filter(n => n.type === "category");
  const catRadius = WORLD_RADIUS * 0.55;
  categoryNodes.forEach((cat, i) => {
    const phi = (i / Math.max(categoryNodes.length, 1)) * Math.PI * 2;
    const theta = Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    const n3d: Node3D = {
      ...cat,
      x: Math.cos(phi) * Math.sin(theta) * catRadius,
      y: Math.cos(theta) * catRadius * 0.5,
      z: Math.sin(phi) * Math.sin(theta) * catRadius,
    };
    nodes.push(n3d);
    nodeMap.set(n3d.id, n3d);
  });

  const catMemMap = new Map<string, string[]>();
  for (const edge of data.edges) {
    if (edge.type === "contains") {
      if (!catMemMap.has(edge.source)) catMemMap.set(edge.source, []);
      catMemMap.get(edge.source)!.push(edge.target);
    }
  }

  const memoryNodes = data.nodes.filter(n => n.type === "memory");
  for (const mem of memoryNodes) {
    let parentCat: Node3D | undefined;
    for (const [catId, memIds] of catMemMap) {
      if (memIds.includes(mem.id)) {
        parentCat = nodeMap.get(catId);
        break;
      }
    }

    const spread = 40 + Math.random() * 30;
    const phi = Math.random() * Math.PI * 2;
    const theta = Math.random() * Math.PI;
    const ox = Math.cos(phi) * Math.sin(theta) * spread;
    const oy = Math.cos(theta) * spread * 0.6;
    const oz = Math.sin(phi) * Math.sin(theta) * spread;

    const n3d: Node3D = {
      ...mem,
      x: (parentCat?.x || 0) + ox,
      y: (parentCat?.y || 0) + oy,
      z: (parentCat?.z || 0) + oz,
    };
    nodes.push(n3d);
    nodeMap.set(n3d.id, n3d);
  }

  const tagMemMap = new Map<string, string[]>();
  for (const edge of data.edges) {
    if (edge.type === "tagged_with") {
      if (!tagMemMap.has(edge.target)) tagMemMap.set(edge.target, []);
      tagMemMap.get(edge.target)!.push(edge.source);
    }
  }

  const tagNodes = data.nodes.filter(n => n.type === "tag");
  for (const tag of tagNodes) {
    const connectedMemIds = tagMemMap.get(tag.id) || [];
    let avgX = 0, avgY = 0, avgZ = 0, count = 0;
    for (const memId of connectedMemIds) {
      const m = nodeMap.get(memId);
      if (m) { avgX += m.x; avgY += m.y; avgZ += m.z; count++; }
    }
    if (count > 0) {
      avgX /= count; avgY /= count; avgZ /= count;
    }
    const push = 20 + Math.random() * 15;
    const phi = Math.random() * Math.PI * 2;
    const n3d: Node3D = {
      ...tag,
      x: avgX + Math.cos(phi) * push,
      y: avgY + (Math.random() - 0.5) * push,
      z: avgZ + Math.sin(phi) * push,
    };
    nodes.push(n3d);
    nodeMap.set(n3d.id, n3d);
  }

  return nodes;
}

function projectNode(
  node: Node3D,
  rotY: number,
  rotX: number,
  zoom: number,
  panX: number,
  panY: number,
  cx: number,
  cy: number,
): ProjectedNode {
  const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
  let rx = node.x * cosY - node.z * sinY;
  let rz = node.x * sinY + node.z * cosY;
  let ry = node.y;

  const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
  const ry2 = ry * cosX - rz * sinX;
  const rz2 = ry * sinX + rz * cosX;
  ry = ry2;
  rz = rz2;

  const perspectiveDivisor = 1 + rz / (FOCAL_LENGTH * zoom);
  const safeDiv = Math.max(perspectiveDivisor, 0.2);
  const px = cx + (rx * zoom) / safeDiv + panX;
  const py = cy + (ry * zoom) / safeDiv + panY;
  const scale = zoom / safeDiv;
  const depthOpacity = Math.max(0.15, Math.min(1, 1 - rz / (WORLD_RADIUS * 2)));

  return { ...node, px, py, scale, depthOpacity };
}

export function KnowledgeGraphScreen() {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { user } = useAuth();
  const userId = user?.id;

  const [nodes3D, setNodes3D] = useState<Node3D[]>([]);
  const [selectedNode, setSelectedNode] = useState<ProjectedNode | null>(null);
  const [rotationY, setRotationY] = useState(0);
  const [rotationX, setRotationX] = useState(0.15);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [autoRotate, setAutoRotate] = useState(true);

  const savedRotY = useRef(0);
  const savedRotX = useRef(0.15);
  const savedZoom = useRef(1);
  const savedPan = useRef({ x: 0, y: 0 });

  const fadeIn = useSharedValue(0);

  const graphCX = SCREEN_WIDTH / 2;
  const graphCY = (SCREEN_HEIGHT - headerHeight) / 2;

  const { data: graphData, isLoading } = useQuery<GraphData>({
    queryKey: ["/api/memories/knowledge-graph", { userId }],
    queryFn: async () => {
      if (!userId) return { nodes: [], edges: [], stats: { totalMemories: 0, categories: 0, tags: 0, connections: 0 } };
      const res = await fetch(`${getApiUrl()}/api/memories/knowledge-graph?userId=${userId}`);
      if (!res.ok) throw new Error("Failed to fetch knowledge graph");
      return res.json();
    },
    enabled: !!userId,
  });

  useEffect(() => {
    if (graphData && graphData.nodes.length > 0) {
      const laid = layout3D(graphData);
      setNodes3D(laid);
      fadeIn.value = withTiming(1, { duration: 800, easing: Easing.out(Easing.ease) });
    }
  }, [graphData]);

  useEffect(() => {
    if (!autoRotate) return;
    const interval = setInterval(() => {
      setRotationY(prev => prev + 0.004);
    }, 32);
    return () => clearInterval(interval);
  }, [autoRotate]);

  const updateRotation = useCallback((y: number, x: number) => {
    setRotationY(y);
    setRotationX(x);
  }, []);

  const updateZoom = useCallback((z: number) => {
    setZoomLevel(z);
  }, []);

  const updatePan = useCallback((x: number, y: number) => {
    setPanOffset({ x, y });
  }, []);

  const panGesture = Gesture.Pan()
    .onBegin(() => {
      runOnJS(setAutoRotate)(false);
      savedRotY.current = rotationY;
      savedRotX.current = rotationX;
    })
    .onUpdate((e) => {
      const newY = savedRotY.current + e.translationX * 0.005;
      const newX = Math.max(-0.8, Math.min(0.8, savedRotX.current - e.translationY * 0.005));
      runOnJS(updateRotation)(newY, newX);
    });

  const pinchGesture = Gesture.Pinch()
    .onBegin(() => {
      runOnJS(setAutoRotate)(false);
      savedZoom.current = zoomLevel;
    })
    .onUpdate((e) => {
      const newZ = Math.max(0.4, Math.min(3, savedZoom.current * e.scale));
      runOnJS(updateZoom)(newZ);
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      runOnJS(setAutoRotate)(true);
      runOnJS(updateRotation)(0, 0.15);
      runOnJS(updateZoom)(1);
      runOnJS(updatePan)(0, 0);
      runOnJS(setSelectedNode)(null);
    });

  const composed = Gesture.Simultaneous(panGesture, pinchGesture, doubleTap);

  const projected = useMemo(() => {
    if (!nodes3D.length) return [];
    return nodes3D
      .map(n => projectNode(n, rotationY, rotationX, zoomLevel, panOffset.x, panOffset.y, graphCX, graphCY))
      .sort((a, b) => {
        const az = a.x * Math.sin(rotationY) + a.z * Math.cos(rotationY);
        const bz = b.x * Math.sin(rotationY) + b.z * Math.cos(rotationY);
        return az - bz;
      });
  }, [nodes3D, rotationY, rotationX, zoomLevel, panOffset, graphCX, graphCY]);

  const projectedMap = useMemo(() => {
    const m = new Map<string, ProjectedNode>();
    projected.forEach(n => m.set(n.id, n));
    return m;
  }, [projected]);

  const handleNodePress = useCallback((node: ProjectedNode) => {
    setSelectedNode(prev => prev?.id === node.id ? null : node);
  }, []);

  const fadeInStyle = useAnimatedStyle(() => ({
    opacity: fadeIn.value,
  }));

  const getNodeRadius = (node: ProjectedNode): number => {
    const base = node.type === "user" ? 18 : node.type === "category" ? 10 : node.type === "tag" ? 4 : 6;
    return base * node.scale;
  };

  const getNodeAlpha = (node: ProjectedNode): number => {
    const baseAlpha = node.type === "user" ? 1 : node.type === "category" ? 0.85 : node.type === "memory" ? 0.5 : 0.35;
    return baseAlpha * node.depthOpacity;
  };

  const getEdgeDepth = (source: ProjectedNode, target: ProjectedNode): number => {
    return Math.min(source.depthOpacity, target.depthOpacity);
  };

  const stats = graphData?.stats;
  const edges = graphData?.edges || [];

  if (isLoading) {
    return (
      <ThemedView style={[styles.container, { paddingTop: headerHeight }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={theme.primaryAccent} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            mapping your mind...
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  if (!graphData || graphData.nodes.length === 0) {
    return (
      <ThemedView style={[styles.container, { paddingTop: headerHeight }]}>
        <View style={styles.emptyContainer}>
          <Feather name="share-2" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            no knowledge yet
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            start chatting and i'll build a map of what makes you unique
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  const accentColor = theme.primaryAccent;
  const isNodeHighlighted = (nodeId: string): boolean => {
    if (!selectedNode) return true;
    if (nodeId === selectedNode.id) return true;
    return edges.some(
      e => (e.source === selectedNode.id && e.target === nodeId) ||
           (e.target === selectedNode.id && e.source === nodeId)
    );
  };

  return (
    <ThemedView style={styles.container}>
      <GestureDetector gesture={composed}>
        <Animated.View style={[styles.graphFill, fadeInStyle]}>
          <Svg width={SCREEN_WIDTH} height={SCREEN_HEIGHT} viewBox={`0 0 ${SCREEN_WIDTH} ${SCREEN_HEIGHT}`}>
            <Defs>
              <RadialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={accentColor} stopOpacity={isDark ? "0.15" : "0.08"} />
                <Stop offset="60%" stopColor={accentColor} stopOpacity={isDark ? "0.04" : "0.02"} />
                <Stop offset="100%" stopColor={accentColor} stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={accentColor} stopOpacity="0.6" />
                <Stop offset="100%" stopColor={accentColor} stopOpacity="0" />
              </RadialGradient>
              <LinearGradient id="fadeBottom" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={theme.backgroundRoot} stopOpacity="0" />
                <Stop offset="100%" stopColor={theme.backgroundRoot} stopOpacity="1" />
              </LinearGradient>
              <LinearGradient id="fadeTop" x1="0" y1="1" x2="0" y2="0">
                <Stop offset="0%" stopColor={theme.backgroundRoot} stopOpacity="0" />
                <Stop offset="100%" stopColor={theme.backgroundRoot} stopOpacity="1" />
              </LinearGradient>
            </Defs>

            <Circle
              cx={graphCX}
              cy={graphCY}
              r={WORLD_RADIUS * zoomLevel * 1.5}
              fill="url(#centerGlow)"
            />

            {edges.map((edge, i) => {
              const source = projectedMap.get(edge.source);
              const target = projectedMap.get(edge.target);
              if (!source || !target) return null;

              const depth = getEdgeDepth(source, target);
              const highlighted = isNodeHighlighted(edge.source) && isNodeHighlighted(edge.target);
              const baseOpacity = selectedNode ? (highlighted ? 0.3 : 0.03) : 0.12;

              return (
                <Line
                  key={`e-${i}`}
                  x1={source.px}
                  y1={source.py}
                  x2={target.px}
                  y2={target.py}
                  stroke={accentColor}
                  strokeWidth={Math.max(0.3, (edge.type === "related" ? 1.2 : 0.6) * Math.min(source.scale, target.scale))}
                  opacity={baseOpacity * depth}
                  strokeDasharray={edge.type === "tagged_with" ? "2,2" : undefined}
                />
              );
            })}

            {projected.map((node) => {
              const r = getNodeRadius(node);
              const alpha = getNodeAlpha(node);
              const highlighted = isNodeHighlighted(node.id);
              const isSelected = selectedNode?.id === node.id;
              const dimFactor = highlighted ? 1 : 0.12;

              if (r < 1) return null;

              return (
                <G key={node.id}>
                  {node.type === "user" ? (
                    <Circle
                      cx={node.px}
                      cy={node.py}
                      r={r * 3}
                      fill="url(#nodeGlow)"
                      opacity={dimFactor}
                    />
                  ) : null}
                  <Circle
                    cx={node.px}
                    cy={node.py}
                    r={isSelected ? r * 1.3 : r}
                    fill={accentColor}
                    opacity={alpha * dimFactor}
                    onPress={() => handleNodePress(node)}
                  />
                  {isSelected ? (
                    <Circle
                      cx={node.px}
                      cy={node.py}
                      r={r * 1.8}
                      fill="none"
                      stroke={accentColor}
                      strokeWidth={0.8}
                      opacity={0.4}
                    />
                  ) : null}
                  {node.type === "user" && r > 8 ? (
                    <SvgText
                      x={node.px}
                      y={node.py + r + 14}
                      fontSize={12 * node.scale}
                      fill={theme.text}
                      textAnchor="middle"
                      fontFamily="Manrope_600SemiBold"
                      opacity={node.depthOpacity * dimFactor}
                    >
                      you
                    </SvgText>
                  ) : null}
                  {node.type === "category" && r > 5 && !isSelected ? (
                    <SvgText
                      x={node.px}
                      y={node.py + r + 11}
                      fontSize={Math.max(8, 9 * node.scale)}
                      fill={theme.textSecondary}
                      textAnchor="middle"
                      fontFamily="Manrope_400Regular"
                      opacity={node.depthOpacity * 0.7 * dimFactor}
                    >
                      {node.label.length > 14 ? node.label.slice(0, 13) + "\u2026" : node.label}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}

            {/* Fade edges for depth */}
            <G>
              <Circle
                cx={0}
                cy={0}
                r={0}
                fill="transparent"
              />
            </G>
          </Svg>
        </Animated.View>
      </GestureDetector>

      {selectedNode ? (
        <Pressable
          style={[
            styles.detailCard,
            {
              backgroundColor: isDark ? "rgba(20,20,20,0.92)" : "rgba(255,255,255,0.92)",
              borderColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
              bottom: insets.bottom + 16,
            },
          ]}
          onPress={() => setSelectedNode(null)}
        >
          <View style={styles.detailHeader}>
            <View style={[styles.detailDot, { backgroundColor: accentColor, opacity: getNodeAlpha(selectedNode) }]} />
            <ThemedText style={[styles.detailType, { color: theme.textTertiary }]}>
              {selectedNode.type === "user" ? "you" : selectedNode.type}
            </ThemedText>
          </View>
          <ThemedText style={[styles.detailLabel, { color: theme.text }]} numberOfLines={2}>
            {selectedNode.label}
          </ThemedText>
          {selectedNode.strength ? (
            <View style={styles.strengthRow}>
              {Array.from({ length: 5 }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.strengthBar,
                    {
                      backgroundColor: i < selectedNode.strength! ? accentColor : (isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)"),
                    },
                  ]}
                />
              ))}
            </View>
          ) : null}
          {selectedNode.category ? (
            <ThemedText style={[styles.detailCategory, { color: theme.textTertiary }]}>
              {selectedNode.category}
            </ThemedText>
          ) : null}
        </Pressable>
      ) : null}

      <View
        style={[
          styles.statsOverlay,
          {
            top: headerHeight + 8,
            left: 16,
          },
        ]}
      >
        <ThemedText style={[styles.statsText, { color: theme.textTertiary }]}>
          {stats?.totalMemories || 0} memories
        </ThemedText>
        <View style={[styles.statsDivider, { backgroundColor: theme.textTertiary }]} />
        <ThemedText style={[styles.statsText, { color: theme.textTertiary }]}>
          {stats?.connections || 0} links
        </ThemedText>
      </View>

      {!autoRotate ? (
        <Pressable
          style={[
            styles.resetButton,
            {
              bottom: insets.bottom + (selectedNode ? 110 : 16),
              backgroundColor: isDark ? "rgba(20,20,20,0.8)" : "rgba(255,255,255,0.8)",
              borderColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
            },
          ]}
          onPress={() => {
            setAutoRotate(true);
            setRotationX(0.15);
            setZoomLevel(1);
            setPanOffset({ x: 0, y: 0 });
            setSelectedNode(null);
          }}
        >
          <Feather name="refresh-cw" size={14} color={theme.textSecondary} />
        </Pressable>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  graphFill: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.md,
  },
  loadingText: {
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "Manrope_600SemiBold",
    marginTop: Spacing.sm,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  detailCard: {
    position: "absolute",
    left: 16,
    right: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  detailDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  detailType: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  detailLabel: {
    fontSize: 16,
    fontFamily: "Manrope_600SemiBold",
    lineHeight: 22,
  },
  detailCategory: {
    fontSize: 12,
    marginTop: 4,
  },
  strengthRow: {
    flexDirection: "row",
    gap: 3,
    marginTop: 8,
  },
  strengthBar: {
    width: 20,
    height: 3,
    borderRadius: 1.5,
  },
  statsOverlay: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statsText: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
  statsDivider: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    opacity: 0.4,
  },
  resetButton: {
    position: "absolute",
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default KnowledgeGraphScreen;
