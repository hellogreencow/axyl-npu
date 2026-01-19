import { Platform } from "react-native";

interface AvailabilityResult {
  isAvailable: boolean;
  status: string;
  reason?: string;
  iosVersion: string;
}

interface GenerationResult {
  text: string;
  finishReason: string;
  model: string;
  toolCalls?: ToolCall[];
}

interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

let FoundationModelsModule: any = null;

try {
  if (Platform.OS === "ios") {
    FoundationModelsModule = require("expo-modules-core").requireNativeModule("FoundationModels");
  }
} catch (e) {
  console.log("FoundationModels native module not available (requires dev build with iOS 26+)");
}

export async function isAppleFoundationModelsAvailable(): Promise<boolean> {
  if (!FoundationModelsModule) return false;
  
  try {
    return await FoundationModelsModule.isAvailable();
  } catch (e) {
    return false;
  }
}

export async function getAppleFoundationModelsAvailability(): Promise<AvailabilityResult> {
  if (!FoundationModelsModule) {
    return {
      isAvailable: false,
      status: "not_installed",
      reason: Platform.OS !== "ios" 
        ? "Apple Foundation Models only available on iOS" 
        : "Requires development build with iOS 26+",
      iosVersion: "N/A",
    };
  }
  
  try {
    return await FoundationModelsModule.getAvailability();
  } catch (e) {
    return {
      isAvailable: false,
      status: "error",
      reason: String(e),
      iosVersion: "N/A",
    };
  }
}

export async function generateWithAppleFoundationModels(
  prompt: string,
  options?: {
    systemPrompt?: string;
    maxTokens?: number;
  }
): Promise<GenerationResult> {
  if (!FoundationModelsModule) {
    throw new Error("Apple Foundation Models not available");
  }
  
  return await FoundationModelsModule.generateText(
    prompt,
    options?.systemPrompt ?? null,
    options?.maxTokens ?? null
  );
}

export async function generateWithTools(
  prompt: string,
  tools: Array<{
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }>,
  options?: {
    systemPrompt?: string;
  }
): Promise<GenerationResult> {
  if (!FoundationModelsModule) {
    throw new Error("Apple Foundation Models not available");
  }
  
  return await FoundationModelsModule.generateWithTools(
    prompt,
    options?.systemPrompt ?? null,
    tools
  );
}

export async function chatWithAppleFoundationModels(
  messages: ChatMessage[],
  systemPrompt?: string
): Promise<GenerationResult> {
  if (!FoundationModelsModule) {
    throw new Error("Apple Foundation Models not available");
  }
  
  return await FoundationModelsModule.chat(messages, systemPrompt ?? null);
}

export function isModuleInstalled(): boolean {
  return FoundationModelsModule !== null;
}
