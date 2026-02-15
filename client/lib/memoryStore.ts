import AsyncStorage from "@react-native-async-storage/async-storage";

const MEMORY_KEY = "@jarvis_memories";
const MEMORY_INDEX_KEY = "@jarvis_memory_index";

export interface Memory {
  id: string;
  content: string;
  embedding?: number[];
  timestamp: number;
  type: "fact" | "preference" | "context" | "conversation";
  metadata?: Record<string, unknown>;
  importance: number;
}

interface MemoryIndex {
  memories: Memory[];
  lastUpdated: number;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

function simpleEmbedding(text: string): number[] {
  const normalized = text.toLowerCase();
  const words = normalized.split(/\s+/).filter(w => w.length > 2);
  
  const dimensions = 128;
  const embedding = new Array(dimensions).fill(0);
  
  for (const word of words) {
    let hash = 0;
    for (let i = 0; i < word.length; i++) {
      hash = ((hash << 5) - hash) + word.charCodeAt(i);
      hash = hash & hash;
    }
    
    for (let i = 0; i < dimensions; i++) {
      embedding[i] += Math.sin(hash * (i + 1)) * 0.1;
    }
  }
  
  const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
  if (magnitude > 0) {
    for (let i = 0; i < embedding.length; i++) {
      embedding[i] /= magnitude;
    }
  }
  
  return embedding;
}

export async function getAllMemories(): Promise<Memory[]> {
  try {
    const indexJson = await AsyncStorage.getItem(MEMORY_INDEX_KEY);
    if (!indexJson) return [];
    
    const index: MemoryIndex = JSON.parse(indexJson);
    return index.memories;
  } catch (e) {
    console.error("Failed to get memories:", e);
    return [];
  }
}

export async function addMemory(
  content: string,
  type: Memory["type"],
  importance: number = 0.5,
  metadata?: Record<string, unknown>
): Promise<Memory> {
  const memories = await getAllMemories();
  
  const memory: Memory = {
    id: generateId(),
    content,
    embedding: simpleEmbedding(content),
    timestamp: Date.now(),
    type,
    importance,
    metadata,
  };
  
  memories.push(memory);
  
  const sortedMemories = memories
    .sort((a, b) => (b.importance * 0.3 + (b.timestamp / Date.now()) * 0.7) - 
                    (a.importance * 0.3 + (a.timestamp / Date.now()) * 0.7))
    .slice(0, 1000);
  
  const index: MemoryIndex = {
    memories: sortedMemories,
    lastUpdated: Date.now(),
  };
  
  await AsyncStorage.setItem(MEMORY_INDEX_KEY, JSON.stringify(index));
  
  return memory;
}

export async function searchMemories(
  query: string,
  limit: number = 5,
  typeFilter?: Memory["type"]
): Promise<Memory[]> {
  const memories = await getAllMemories();
  const queryEmbedding = simpleEmbedding(query);
  
  let filtered = memories;
  if (typeFilter) {
    filtered = memories.filter(m => m.type === typeFilter);
  }
  
  const scored = filtered.map(memory => ({
    memory,
    score: memory.embedding 
      ? cosineSimilarity(queryEmbedding, memory.embedding) * memory.importance
      : 0,
  }));
  
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    // Higher threshold: avoid low-signal memories polluting context.
    .filter(s => s.score > 0.2)
    .map(s => s.memory);
}

export async function deleteMemory(id: string): Promise<void> {
  const memories = await getAllMemories();
  const filtered = memories.filter(m => m.id !== id);
  
  const index: MemoryIndex = {
    memories: filtered,
    lastUpdated: Date.now(),
  };
  
  await AsyncStorage.setItem(MEMORY_INDEX_KEY, JSON.stringify(index));
}

export async function clearAllMemories(): Promise<void> {
  await AsyncStorage.removeItem(MEMORY_INDEX_KEY);
}

export async function extractAndStoreMemories(
  userMessage: string,
  assistantResponse: string
): Promise<void> {
  const factPatterns = [
    /my name is (\w+)/i,
    /i am (\w+)/i,
    /i live in (.+)/i,
    /i work at (.+)/i,
    /i work as (.+)/i,
    /my (favorite|favourite) (.+) is (.+)/i,
    /i (like|love|prefer|hate|dislike) (.+)/i,
    /i'm (\d+) years old/i,
    /my birthday is (.+)/i,
    /i have (\d+) (.+)/i,
  ];
  
  for (const pattern of factPatterns) {
    const match = userMessage.match(pattern);
    if (match) {
      await addMemory(userMessage, "preference", 0.9);
      break;
    }
  }
  
  if (userMessage.length > 100) {
    await addMemory(
      `User discussed: ${userMessage.substring(0, 200)}...`,
      "context",
      0.4
    );
  }
}

export async function getRelevantContext(query: string): Promise<string> {
  // Keep this short; large injected memory blocks can degrade answer quality.
  const memories = await searchMemories(query, 3);
  
  if (memories.length === 0) {
    return "";
  }
  
  const contextParts = memories.map(m => `- ${m.content}`);
  return `Relevant memories:\n${contextParts.join("\n")}`;
}

export async function getMemoryStats(): Promise<{
  total: number;
  byType: Record<Memory["type"], number>;
}> {
  const memories = await getAllMemories();
  
  const byType: Record<Memory["type"], number> = {
    fact: 0,
    preference: 0,
    context: 0,
    conversation: 0,
  };
  
  for (const memory of memories) {
    byType[memory.type]++;
  }
  
  return {
    total: memories.length,
    byType,
  };
}
