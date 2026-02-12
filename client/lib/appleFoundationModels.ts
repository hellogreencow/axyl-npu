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
let moduleLoadAttempted = false;
let moduleLoadFailed = false;

function getFoundationModelsModule(): any {
  if (moduleLoadAttempted) return FoundationModelsModule;
  moduleLoadAttempted = true;

  if (Platform.OS !== "ios") {
    moduleLoadFailed = true;
    return null;
  }

  try {
    const expoModulesCore = require("expo-modules-core");
    if (expoModulesCore && typeof expoModulesCore.requireNativeModule === "function") {
      try {
        FoundationModelsModule = expoModulesCore.requireNativeModule("FoundationModels");
      } catch (innerError) {
        console.log("FoundationModels native module not registered");
        FoundationModelsModule = null;
        moduleLoadFailed = true;
      }
    } else {
      moduleLoadFailed = true;
    }
  } catch (e) {
    console.log("FoundationModels native module not available (requires dev build with iOS 26+)");
    FoundationModelsModule = null;
    moduleLoadFailed = true;
  }

  return FoundationModelsModule;
}

export function isModuleInstalled(): boolean {
  try {
    return getFoundationModelsModule() !== null;
  } catch {
    return false;
  }
}

export async function isAppleFoundationModelsAvailable(): Promise<boolean> {
  try {
    const mod = getFoundationModelsModule();
    if (!mod) return false;
    return await mod.isAvailable();
  } catch (e) {
    return false;
  }
}

export async function getAppleFoundationModelsAvailability(): Promise<AvailabilityResult> {
  try {
    const mod = getFoundationModelsModule();
    if (!mod) {
      return {
        isAvailable: false,
        status: "not_installed",
        reason: Platform.OS !== "ios" 
          ? "Apple Intelligence is only available on iOS" 
          : "Requires iOS 26+ with Apple Intelligence enabled on your device",
        iosVersion: "N/A",
      };
    }
    return await mod.getAvailability();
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
  const mod = getFoundationModelsModule();
  if (!mod) {
    throw new Error("Apple Foundation Models not available");
  }
  
  return await mod.generateText(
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
  const mod = getFoundationModelsModule();
  if (!mod) {
    throw new Error("Apple Foundation Models not available");
  }
  
  return await mod.generateWithTools(
    prompt,
    options?.systemPrompt ?? null,
    tools
  );
}

export async function chatWithAppleFoundationModels(
  messages: ChatMessage[],
  systemPrompt?: string
): Promise<GenerationResult> {
  const mod = getFoundationModelsModule();
  if (!mod) {
    throw new Error("Apple Foundation Models not available");
  }
  
  return await mod.chat(messages, systemPrompt ?? null);
}
