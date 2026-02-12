import { Platform } from "react-native";
import { 
  isAppleFoundationModelsAvailable, 
  chatWithAppleFoundationModels,
  getAppleFoundationModelsAvailability 
} from "./appleFoundationModels";
import { 
  llamaService, 
  LlamaServiceStatus 
} from "./llamaService";
import { 
  extractAndStoreMemories,
  getRelevantContext 
} from "./memoryStore";
import { 
  executeTool, 
  getToolsForAI,
  initializePlugins 
} from "./pluginSystem";
import { getApiUrl } from "./query-client";

async function fetchServerMemories(userId: string, context: string): Promise<string> {
  try {
    const params = new URLSearchParams({ userId, context: context.slice(0, 200) });
    const response = await fetch(new URL(`/api/memories/relevant?${params}`, getApiUrl()).toString());
    if (!response.ok) return "";
    const memories = await response.json();
    if (!Array.isArray(memories) || memories.length === 0) return "";
    return `\nThings I remember about you:\n${memories.map((m: any) => `- ${m.content}`).join('\n')}`;
  } catch {
    return "";
  }
}

export type AIProvider = "apple" | "local" | "cloud";

export interface AIMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface GenerationOptions {
  provider?: AIProvider;
  model?: string;
  systemPrompt?: string;
  useMemory?: boolean;
  useTools?: boolean;
  maxTokens?: number;
  temperature?: number;
  userId?: string;
}

export interface GenerationResult {
  text: string;
  provider: AIProvider;
  model: string;
  toolCalls?: ToolCall[];
  memoryUsed?: string[];
}

let initialized = false;

export async function initializeAI(): Promise<void> {
  if (initialized) return;
  
  await initializePlugins();
  
  initialized = true;
}

export async function getAvailableProviders(): Promise<{
  provider: AIProvider;
  name: string;
  available: boolean;
  models: string[];
  reason?: string;
}[]> {
  const providers: {
    provider: AIProvider;
    name: string;
    available: boolean;
    models: string[];
    reason?: string;
  }[] = [];
  
  if (Platform.OS === "ios") {
    const appleAvailability = await getAppleFoundationModelsAvailability();
    providers.push({
      provider: "apple",
      name: "Apple Foundation Models",
      available: appleAvailability.isAvailable,
      models: appleAvailability.isAvailable ? ["apple-foundation-model"] : [],
      reason: appleAvailability.reason,
    });
  }
  
  const localStatus = llamaService.getStatus();
  providers.push({
    provider: "local",
    name: "Local GGUF Models",
    available: localStatus.isLoaded,
    models: localStatus.currentModel ? [localStatus.currentModel] : [],
    reason: localStatus.isLoaded ? undefined : "No model loaded",
  });
  
  providers.push({
    provider: "cloud",
    name: "Cloud Models (OpenRouter)",
    available: true,
    models: ["meta-llama/llama-3.3-70b-instruct", "anthropic/claude-3.5-sonnet", "openai/gpt-4o"],
  });
  
  return providers;
}

export async function getBestProvider(): Promise<AIProvider> {
  if (Platform.OS === "ios") {
    const appleAvailable = await isAppleFoundationModelsAvailable();
    if (appleAvailable) return "apple";
  }
  
  const localStatus = llamaService.getStatus();
  if (localStatus.isLoaded) return "local";
  
  return "cloud";
}

export async function generateResponse(
  messages: AIMessage[],
  options: GenerationOptions = {}
): Promise<GenerationResult> {
  await initializeAI();
  
  const provider = options.provider || await getBestProvider();
  let systemPrompt = options.systemPrompt || getDefaultSystemPrompt();
  
  if (options.useMemory !== false) {
    const lastUserMessage = messages.filter(m => m.role === "user").pop();
    if (lastUserMessage) {
      if (options.userId) {
        const serverContext = await fetchServerMemories(options.userId, lastUserMessage.content);
        if (serverContext) {
          systemPrompt = `${systemPrompt}\n${serverContext}`;
        }
      } else {
        const context = await getRelevantContext(lastUserMessage.content);
        if (context) {
          systemPrompt = `${systemPrompt}\n\n${context}`;
        }
      }
    }
  }
  
  let result: GenerationResult;
  
  switch (provider) {
    case "apple":
      result = await generateWithApple(messages, systemPrompt, options);
      break;
    case "local":
      result = await generateWithLocal(messages, systemPrompt, options);
      break;
    case "cloud":
    default:
      result = await generateWithCloud(messages, systemPrompt, options);
      break;
  }
  
  if (options.useMemory !== false && messages.length > 0) {
    const lastUserMessage = messages.filter(m => m.role === "user").pop();
    if (lastUserMessage) {
      await extractAndStoreMemories(lastUserMessage.content, result.text);
    }
  }
  
  return result;
}

async function generateWithApple(
  messages: AIMessage[],
  systemPrompt: string,
  options: GenerationOptions
): Promise<GenerationResult> {
  const appleAvailable = await isAppleFoundationModelsAvailable();
  if (!appleAvailable) {
    throw new Error("Apple Intelligence requires iOS 26+ with Apple Intelligence enabled on your device.");
  }

  const formattedMessages = messages.map(m => ({
    role: m.role as "user" | "assistant" | "system",
    content: m.content,
  }));
  
  const response = await chatWithAppleFoundationModels(formattedMessages, systemPrompt);
  
  return {
    text: response.text,
    provider: "apple",
    model: "apple-foundation-model",
  };
}

async function generateWithLocal(
  messages: AIMessage[],
  systemPrompt: string,
  options: GenerationOptions
): Promise<GenerationResult> {
  const localStatus = llamaService.getStatus();
  if (!localStatus.isLoaded) {
    throw new Error("No local model loaded. Download a model first or use a cloud model.");
  }

  const conversationParts: string[] = [];
  
  if (systemPrompt) {
    conversationParts.push(`System: ${systemPrompt}`);
  }
  
  for (const message of messages) {
    if (message.role === "user") {
      conversationParts.push(`User: ${message.content}`);
    } else if (message.role === "assistant") {
      conversationParts.push(`Assistant: ${message.content}`);
    }
  }
  
  conversationParts.push("Assistant:");
  
  const prompt = conversationParts.join("\n\n");
  
  const response = await llamaService.generate({
    messages: [
      { role: "system", content: systemPrompt },
      ...messages.map(m => ({ role: m.role as "user" | "assistant" | "system", content: m.content }))
    ],
    maxTokens: options.maxTokens || 512,
    temperature: options.temperature || 0.7,
  });
  
  const status = llamaService.getStatus();
  
  return {
    text: response,
    provider: "local",
    model: status.currentModel || "local-model",
  };
}

async function generateWithCloud(
  messages: AIMessage[],
  systemPrompt: string,
  options: GenerationOptions
): Promise<GenerationResult> {
  const model = options.model || "meta-llama/llama-3.3-70b-instruct";
  
  const allMessages = [
    { role: "system" as const, content: systemPrompt },
    ...messages.map(m => ({ role: m.role, content: m.content })),
  ];
  
  const tools = options.useTools !== false ? getToolsForAI() : [];
  
  const response = await fetch(new URL("/api/chat", getApiUrl()).toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: allMessages,
      tools: tools.length > 0 ? tools : undefined,
    }),
  });
  
  if (!response.ok) {
    let errorDetail = "";
    try {
      const errorData = await response.json();
      errorDetail = errorData.error || errorData.message || "";
    } catch {}
    
    if (response.status === 402) {
      throw new Error("insufficient credits");
    }
    throw new Error(errorDetail || `Model request failed (${response.status}). Try a different model or send again.`);
  }
  
  const data = await response.json();
  
  if (data.toolCalls && data.toolCalls.length > 0) {
    const toolResults: AIMessage[] = [];
    
    for (const toolCall of data.toolCalls) {
      const execResult = await executeTool(toolCall.name, toolCall.arguments);
      
      toolResults.push({
        role: "tool",
        content: JSON.stringify(execResult.result),
        toolCallId: toolCall.id,
      });
    }
    
    return generateWithCloud(
      [...messages, { role: "assistant", content: "", toolCalls: data.toolCalls }, ...toolResults],
      systemPrompt,
      { ...options, useTools: false }
    );
  }
  
  return {
    text: data.content,
    provider: "cloud",
    model,
  };
}

function getDefaultSystemPrompt(): string {
  return `You are Axyl, a helpful and intelligent AI assistant. You are running on the user's device and can operate offline when using local models. You have access to various tools and can remember important information about the user.

Key capabilities:
- Conversational AI with memory of past interactions
- Access to AI tools for image generation and web search
- Respects user privacy by processing data locally when possible

Be helpful, concise, and friendly. When you learn something important about the user, remember it for future conversations.`;
}

export type { LlamaServiceStatus } from "./llamaService";
