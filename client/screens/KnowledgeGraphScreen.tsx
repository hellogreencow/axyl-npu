import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  Pressable,
  ScrollView,
} from "react-native";
import Svg, { Circle, Line, Text as SvgText, G, Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from "react-native-reanimated";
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
const GRAPH_WIDTH = SCREEN_WIDTH;
const GRAPH_HEIGHT = SCREEN_HEIGHT * 0.65;
const CENTER_X = GRAPH_WIDTH / 2;
const CENTER_Y = GRAPH_HEIGHT / 2;

interface GraphNode {
  id: string;
  label: string;
  type: "user" | "category" | "memory" | "tag";
  size: number;
  color: string;
  category?: string;
  strength?: number;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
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

interface PositionedNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function getThemedNodeColor(node: GraphNode, primaryAccent: string): string {
  return primaryAccent;
}

function getNodeAlpha(node: GraphNode, index: number): number {
  switch (node.type) {
    case "user":
      return 1;
    case "category":
      return 0.7 + (index % 3) * 0.1;
    case "memory":
      return 0.4 + (index % 5) * 0.06;
    case "tag":
      return 0.3 + (index % 4) * 0.05;
    default:
      return 0.5;
  }
}

function layoutGraph(data: GraphData): PositionedNode[] {
  if (!data.nodes.length) return [];

  const nodes: PositionedNode[] = data.nodes.map((node) => ({
    ...node,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  }));

  const nodeMap = new Map<string, PositionedNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  const userNode = nodes.find((n) => n.type === "user");
  if (userNode) {
    userNode.x = CENTER_X;
    userNode.y = CENTER_Y;
  }

  const categoryNodes = nodes.filter((n) => n.type === "category");
  const catRadius = Math.min(GRAPH_WIDTH, GRAPH_HEIGHT) * 0.28;
  categoryNodes.forEach((cat, i) => {
    const angle = (i / Math.max(categoryNodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
    cat.x = CENTER_X + Math.cos(angle) * catRadius;
    cat.y = CENTER_Y + Math.sin(angle) * catRadius;
  });

  const memoryNodes = nodes.filter((n) => n.type === "memory");
  const catMemMap = new Map<string, PositionedNode[]>();
  for (const edge of data.edges) {
    if (edge.type === "contains") {
      const mem = nodeMap.get(edge.target);
      if (mem) {
        if (!catMemMap.has(edge.source)) catMemMap.set(edge.source, []);
        catMemMap.get(edge.source)!.push(mem);
      }
    }
  }

  for (const [catId, mems] of catMemMap) {
    const cat = nodeMap.get(catId);
    if (!cat) continue;
    const memRadius = 40 + mems.length * 8;
    mems.forEach((mem, i) => {
      const angle = (i / Math.max(mems.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const jitter = (Math.random() - 0.5) * 10;
      mem.x = cat.x + Math.cos(angle) * (memRadius + jitter);
      mem.y = cat.y + Math.sin(angle) * (memRadius + jitter);
    });
  }

  const unpositionedMems = memoryNodes.filter((m) => m.x === 0 && m.y === 0);
  unpositionedMems.forEach((mem, i) => {
    const angle = (i / Math.max(unpositionedMems.length, 1)) * Math.PI * 2;
    mem.x = CENTER_X + Math.cos(angle) * (catRadius + 60);
    mem.y = CENTER_Y + Math.sin(angle) * (catRadius + 60);
  });

  const tagNodes = nodes.filter((n) => n.type === "tag");
  const tagMemMap = new Map<string, PositionedNode[]>();
  for (const edge of data.edges) {
    if (edge.type === "tagged_with") {
      const tag = nodeMap.get(edge.target);
      const mem = nodeMap.get(edge.source);
      if (tag && mem) {
        if (!tagMemMap.has(tag.id)) tagMemMap.set(tag.id, []);
        tagMemMap.get(tag.id)!.push(mem);
      }
    }
  }

  for (const [tagId, connectedMems] of tagMemMap) {
    const tag = nodeMap.get(tagId);
    if (!tag || connectedMems.length === 0) continue;
    let avgX = 0, avgY = 0;
    connectedMems.forEach((m) => { avgX += m.x; avgY += m.y; });
    avgX /= connectedMems.length;
    avgY /= connectedMems.length;
    const dirX = avgX - CENTER_X;
    const dirY = avgY - CENTER_Y;
    const dist = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
    const pushDist = 25;
    tag.x = avgX + (dirX / dist) * pushDist + (Math.random() - 0.5) * 15;
    tag.y = avgY + (dirY / dist) * pushDist + (Math.random() - 0.5) * 15;
  }

  const unpositionedTags = tagNodes.filter((t) => t.x === 0 && t.y === 0);
  unpositionedTags.forEach((tag, i) => {
    const outerRadius = catRadius + 100;
    const angle = (i / Math.max(unpositionedTags.length, 1)) * Math.PI * 2;
    tag.x = CENTER_X + Math.cos(angle) * outerRadius;
    tag.y = CENTER_Y + Math.sin(angle) * outerRadius;
  });

  for (let iter = 0; iter < 50; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const minDist = (a.size + b.size) * 0.8 + 15;
        if (dist < minDist) {
          const force = (minDist - dist) / dist * 0.3;
          const fx = dx * force;
          const fy = dy * force;
          if (a.type !== "user") { a.x -= fx; a.y -= fy; }
          if (b.type !== "user") { b.x += fx; b.y += fy; }
        }
      }
    }
  }

  const padding = 30;
  nodes.forEach((n) => {
    n.x = Math.max(padding, Math.min(GRAPH_WIDTH - padding, n.x));
    n.y = Math.max(padding, Math.min(GRAPH_HEIGHT - padding, n.y));
  });

  return nodes;
}

const TOOLTIP_MAX_WIDTH = 140;

function truncateLabel(label: string, maxLen: number): string {
  if (label.length <= maxLen) return label;
  return label.slice(0, maxLen - 1) + "...";
}

function NodeTooltip({ node, theme, nx, ny, nodeSize }: { node: PositionedNode; theme: any; nx: number; ny: number; nodeSize: number }) {
  const typeLabels: Record<string, string> = {
    user: "You",
    category: "Category",
    memory: "Memory",
    tag: "Tag",
  };
  const typeLabel = typeLabels[node.type] || node.type;
  const label = truncateLabel(node.label, 40);
  const strengthText = node.strength ? "|".repeat(Math.min(node.strength, 5)) : "";
  const lines: string[] = [typeLabel, label];
  if (strengthText) lines.push(strengthText);
  if (node.category) lines.push(node.category);

  const lineHeight = 13;
  const paddingH = 8;
  const paddingV = 6;
  const tooltipH = lines.length * lineHeight + paddingV * 2;
  const tooltipW = TOOLTIP_MAX_WIDTH;
  let tx = nx - tooltipW / 2;
  let ty = ny - nodeSize - tooltipH - 8;
  if (ty < 5) ty = ny + nodeSize + 8;
  if (tx < 5) tx = 5;
  if (tx + tooltipW > GRAPH_WIDTH - 5) tx = GRAPH_WIDTH - tooltipW - 5;

  return (
    <G>
      <Rect
        x={tx}
        y={ty}
        width={tooltipW}
        height={tooltipH}
        rx={6}
        ry={6}
        fill={theme.backgroundSecondary}
        stroke={theme.border}
        strokeWidth={1}
        opacity={0.95}
      />
      {lines.map((line, i) => (
        <SvgText
          key={i}
          x={tx + paddingH}
          y={ty + paddingV + (i + 1) * lineHeight - 2}
          fontSize={i === 0 ? 9 : 10}
          fill={i === 0 ? theme.textTertiary : theme.text}
          fontWeight={i === 1 ? "600" : "normal"}
          fontFamily={i === 1 ? "Manrope_600SemiBold" : "Manrope_400Regular"}
        >
          {line}
        </SvgText>
      ))}
    </G>
  );
}

export function KnowledgeGraphScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { user } = useAuth();
  const userId = user?.id;

  const [selectedNode, setSelectedNode] = useState<PositionedNode | null>(null);
  const [positionedNodes, setPositionedNodes] = useState<PositionedNode[]>([]);
  const [showLabels, setShowLabels] = useState(true);
  const [filterType, setFilterType] = useState<string | null>(null);
  const [wobbleOffset, setWobbleOffset] = useState(0);

  const pulseAnim = useSharedValue(1);
  const fadeIn = useSharedValue(0);

  useEffect(() => {
    pulseAnim.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  useEffect(() => {
    let frame = 0;
    const interval = setInterval(() => {
      frame += 1;
      setWobbleOffset(frame);
    }, 80);
    return () => clearInterval(interval);
  }, []);

  const getWobble = useCallback((nodeId: string, axis: "x" | "y") => {
    const hash = nodeId.charCodeAt(0) + (nodeId.charCodeAt(1) || 0);
    const speed = 0.04 + (hash % 10) * 0.003;
    const phase = hash * 0.7 + (axis === "y" ? 1.5 : 0);
    return Math.sin(wobbleOffset * speed + phase) * 1.5;
  }, [wobbleOffset]);

  const { data: graphData, isLoading, error } = useQuery<GraphData>({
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
      const laid = layoutGraph(graphData);
      laid.forEach((node) => {
        node.color = getThemedNodeColor(node, theme.primaryAccent);
      });
      setPositionedNodes(laid);
      fadeIn.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.ease) });
    }
  }, [graphData, theme.primaryAccent]);

  const fadeInStyle = useAnimatedStyle(() => ({
    opacity: fadeIn.value,
  }));

  const handleNodePress = useCallback((node: PositionedNode) => {
    setSelectedNode((prev) => (prev?.id === node.id ? null : node));
  }, []);

  const nodeMap = new Map<string, PositionedNode>();
  positionedNodes.forEach((n) => nodeMap.set(n.id, n));

  const filteredNodes = filterType
    ? positionedNodes.filter((n) => n.type === filterType || n.type === "user")
    : positionedNodes;

  const filteredNodeIds = new Set(filteredNodes.map((n) => n.id));
  const filteredEdges = graphData
    ? graphData.edges.filter((e) => filteredNodeIds.has(e.source) && filteredNodeIds.has(e.target))
    : [];

  const stats = graphData?.stats;

  const getEdgeOpacity = (edge: GraphEdge) => {
    if (selectedNode) {
      if (edge.source === selectedNode.id || edge.target === selectedNode.id) return 0.6;
      return 0.05;
    }
    return 0.15;
  };

  const getNodeOpacity = (node: PositionedNode) => {
    if (!selectedNode) return 1;
    if (node.id === selectedNode.id) return 1;
    const connected = graphData?.edges.some(
      (e) =>
        (e.source === selectedNode.id && e.target === node.id) ||
        (e.target === selectedNode.id && e.source === node.id)
    );
    return connected ? 1 : 0.15;
  };

  const legendItems = [
    { color: theme.primaryAccent, label: "you", opacity: 1 },
    { color: theme.primaryAccent, label: "categories", opacity: 0.75 },
    { color: theme.primaryAccent, label: "memories", opacity: 0.45 },
    { color: theme.primaryAccent, label: "themes", opacity: 0.3 },
  ];

  if (isLoading) {
    return (
      <ThemedView style={[styles.container, { paddingTop: headerHeight + Spacing.xl }]}>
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
      <ThemedView style={[styles.container, { paddingTop: headerHeight + Spacing.xl }]}>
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

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + Spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <ThemedText style={[styles.statValue, { color: theme.primaryAccent }]}>
              {stats?.totalMemories || 0}
            </ThemedText>
            <ThemedText style={[styles.statLabel, { color: theme.textTertiary }]}>
              memories
            </ThemedText>
          </View>
          <View style={styles.statItem}>
            <ThemedText style={[styles.statValue, { color: theme.primaryAccent }]}>
              {stats?.categories || 0}
            </ThemedText>
            <ThemedText style={[styles.statLabel, { color: theme.textTertiary }]}>
              facets
            </ThemedText>
          </View>
          <View style={styles.statItem}>
            <ThemedText style={[styles.statValue, { color: theme.primaryAccent }]}>
              {stats?.tags || 0}
            </ThemedText>
            <ThemedText style={[styles.statLabel, { color: theme.textTertiary }]}>
              themes
            </ThemedText>
          </View>
          <View style={styles.statItem}>
            <ThemedText style={[styles.statValue, { color: theme.primaryAccent }]}>
              {stats?.connections || 0}
            </ThemedText>
            <ThemedText style={[styles.statLabel, { color: theme.textTertiary }]}>
              links
            </ThemedText>
          </View>
        </View>

        <Animated.View style={fadeInStyle}>
          <View style={[styles.graphContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
            <Svg width={GRAPH_WIDTH - Spacing.lg * 2} height={GRAPH_HEIGHT} viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}>
              <Defs>
                <RadialGradient id="userGlow" cx="50%" cy="50%" r="50%">
                  <Stop offset="0%" stopColor={theme.primaryAccent} stopOpacity="0.3" />
                  <Stop offset="100%" stopColor={theme.primaryAccent} stopOpacity="0" />
                </RadialGradient>
              </Defs>

              {filteredEdges.map((edge, i) => {
                const source = nodeMap.get(edge.source);
                const target = nodeMap.get(edge.target);
                if (!source || !target) return null;
                const sx = source.x + getWobble(source.id, "x");
                const sy = source.y + getWobble(source.id, "y");
                const tx = target.x + getWobble(target.id, "x");
                const ty = target.y + getWobble(target.id, "y");
                const edgeOpacity = getEdgeOpacity(edge);
                const speed = 0.012 + (i % 7) * 0.004;
                const t = ((wobbleOffset * speed + i * 0.3) % 1);
                const px = sx + (tx - sx) * t;
                const py = sy + (ty - sy) * t;
                return (
                  <G key={`edge-${i}`}>
                    <Line
                      x1={sx}
                      y1={sy}
                      x2={tx}
                      y2={ty}
                      stroke={theme.border}
                      strokeWidth={edge.type === "related" ? 1.5 : 0.8}
                      opacity={edgeOpacity}
                      strokeDasharray={edge.type === "tagged_with" ? "3,3" : undefined}
                    />
                    {edgeOpacity > 0.1 ? (
                      <Circle
                        cx={px}
                        cy={py}
                        r={edge.type === "related" ? 2.5 : 1.8}
                        fill={theme.primaryAccent}
                        opacity={edgeOpacity * 0.8}
                      />
                    ) : null}
                  </G>
                );
              })}

              {filteredNodes.map((node, idx) => {
                const opacity = getNodeOpacity(node);
                const isSelected = selectedNode?.id === node.id;
                const nodeSize = Math.max(node.size * 0.35, node.type === "user" ? 22 : node.type === "category" ? 14 : node.type === "tag" ? 6 : 8);
                const nx = node.x + (node.type === "user" ? 0 : getWobble(node.id, "x"));
                const ny = node.y + (node.type === "user" ? 0 : getWobble(node.id, "y"));
                const alpha = getNodeAlpha(node, idx);

                return (
                  <G key={node.id} opacity={opacity}>
                    {node.type === "user" ? (
                      <Circle
                        cx={nx}
                        cy={ny}
                        r={nodeSize * 2.5}
                        fill="url(#userGlow)"
                      />
                    ) : null}
                    <Circle
                      cx={nx}
                      cy={ny}
                      r={isSelected ? nodeSize + 3 : nodeSize}
                      fill={node.color}
                      opacity={alpha}
                      onPress={() => handleNodePress(node)}
                    />
                    {isSelected ? (
                      <Circle
                        cx={nx}
                        cy={ny}
                        r={nodeSize + 6}
                        fill="none"
                        stroke={node.color}
                        strokeWidth={1.5}
                        opacity={0.5}
                      />
                    ) : null}
                    {showLabels && !isSelected && (node.type === "user" || node.type === "category") ? (
                      <SvgText
                        x={nx}
                        y={ny + nodeSize + 12}
                        fontSize={node.type === "user" ? 12 : 10}
                        fill={theme.textSecondary}
                        textAnchor="middle"
                        fontFamily={node.type === "user" ? "Manrope_600SemiBold" : "Manrope_400Regular"}
                      >
                        {node.label}
                      </SvgText>
                    ) : null}
                  </G>
                );
              })}

              {selectedNode && nodeMap.has(selectedNode.id) ? (() => {
                const sn = selectedNode;
                const snSize = Math.max(sn.size * 0.35, sn.type === "user" ? 22 : sn.type === "category" ? 14 : sn.type === "tag" ? 6 : 8);
                const snx = sn.x + (sn.type === "user" ? 0 : getWobble(sn.id, "x"));
                const sny = sn.y + (sn.type === "user" ? 0 : getWobble(sn.id, "y"));
                return <NodeTooltip node={sn} theme={theme} nx={snx} ny={sny} nodeSize={snSize} />;
              })() : null}
            </Svg>
          </View>
        </Animated.View>

        <View style={styles.filterRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            <Pressable
              style={[
                styles.filterChip,
                {
                  backgroundColor: !filterType ? theme.primaryAccent : theme.backgroundSecondary,
                  borderColor: theme.border,
                },
              ]}
              onPress={() => setFilterType(null)}
            >
              <ThemedText
                style={[styles.filterText, { color: !filterType ? "#fff" : theme.textSecondary }]}
              >
                all
              </ThemedText>
            </Pressable>
            {(["category", "memory", "tag"] as const).map((type) => (
              <Pressable
                key={type}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: filterType === type ? theme.primaryAccent : theme.backgroundSecondary,
                    borderColor: theme.border,
                  },
                ]}
                onPress={() => setFilterType(filterType === type ? null : type)}
              >
                <ThemedText
                  style={[styles.filterText, { color: filterType === type ? "#fff" : theme.textSecondary }]}
                >
                  {type === "category" ? "facets" : type === "memory" ? "memories" : "themes"}
                </ThemedText>
              </Pressable>
            ))}
            <Pressable
              style={[styles.filterChip, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              onPress={() => setShowLabels(!showLabels)}
            >
              <Feather name={showLabels ? "eye" : "eye-off"} size={14} color={theme.textSecondary} />
            </Pressable>
          </ScrollView>
        </View>

        <View style={styles.legendSection}>
          <ThemedText style={[styles.legendTitle, { color: theme.textTertiary }]}>
            legend
          </ThemedText>
          <View style={styles.legendGrid}>
            {legendItems.map((item) => (
              <View key={item.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: item.color, opacity: item.opacity }]} />
                <ThemedText style={[styles.legendLabel, { color: theme.textTertiary }]}>
                  {item.label}
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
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
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: Spacing.md,
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    fontSize: 22,
    fontFamily: "Manrope_600SemiBold",
  },
  statLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  graphContainer: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: Spacing.md,
  },
  filterRow: {
    marginBottom: Spacing.md,
  },
  filterScroll: {
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
  },
  legendSection: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  legendTitle: {
    fontSize: 12,
    marginBottom: Spacing.sm,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  legendGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginRight: Spacing.sm,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 12,
  },
});

export default KnowledgeGraphScreen;
