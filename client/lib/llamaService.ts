import { NativeModules, Platform } from "react-native";
import { getEffectiveModelPath, LocalModelConfig } from "./localLLM";

let llamaRn: typeof import("llama.rn") | null = null;
let currentContext: any = null;
let nexaModule: NexaNativeModule | null = null;

async function loadLlamaRn() {
  if (llamaRn) return llamaRn;
  
  try {
    llamaRn = await import("llama.rn");
    return llamaRn;
  } catch (error) {
    console.log("llama.rn not available - native module required");
    return null;
  }
}

interface NexaNativeModule {
  isAvailable: () => Promise<boolean>;
  initialize: () => Promise<boolean>;
  loadModel: (modelPath: string, modelId: string, maxTokens: number, nexaModelName: string | null) => Promise<{ success: boolean; error?: string; backend?: string }>;
  generate: (
    messages: ChatMessage[],
    maxTokens: number,
    temperature: number
  ) => Promise<{
    text: string;
    backend?: string;
    ttftMs?: number;
    decodeTimeMs?: number;
    decodingSpeed?: number;
    stopReason?: string;
  }>;
  unloadModel: () => Promise<boolean>;
  getStatus: () => Promise<{
    isAvailable: boolean;
    isLoaded: boolean;
    currentModel?: string | null;
    backend?: string | null;
    error?: string | null;
  }>;
}

function loadNexaModule(): NexaNativeModule | null {
  if (Platform.OS !== "android") return null;
  if (nexaModule) return nexaModule;

  const module = NativeModules.NexaLocalAi as NexaNativeModule | undefined;
  if (!module) {
    console.log("NexaLocalAi native module not registered");
    return null;
  }

  nexaModule = module;
  return nexaModule;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

export interface GenerateOptions {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  onToken?: (token: string) => void;
}

function trimMessagesForLocalAi(messages: ChatMessage[]): ChatMessage[] {
  // Local models have hard context limits and large prompts can look like "timeouts".
  // Keep the most recent turns and cap the total prompt size (rough char budget).
  const MAX_TOTAL_CHARS = 12_000;
  const MAX_TURNS = 12; // last messages (system handled separately)

  const system = messages.find((m) => m.role === "system");
  const nonSystem = messages.filter((m) => m.role !== "system");

  const tail = nonSystem.slice(-MAX_TURNS);
  const picked: ChatMessage[] = [];
  if (system) picked.push({ ...system, content: system.content.slice(0, 2000) });

  // Add from the end until we hit the budget, then reverse to preserve chronology.
  let used = picked.reduce((acc, m) => acc + m.content.length, 0);
  const reversed: ChatMessage[] = [];
  for (let i = tail.length - 1; i >= 0; i--) {
    const m = tail[i];
    const content = (m.content || "").trim();
    if (!content) continue;
    const clipped = content.length > 2000 ? content.slice(0, 2000) : content;
    const cost = clipped.length + 32;
    if (used + cost > MAX_TOTAL_CHARS) break;
    reversed.push({ ...m, content: clipped });
    used += cost;
  }
  reversed.reverse();
  picked.push(...reversed);
  return picked;
}

export interface LlamaServiceStatus {
  isAvailable: boolean;
  isLoaded: boolean;
  currentModel: string | null;
  backend: string | null;
  lastProfile: {
    ttftMs: number | null;
    decodeTimeMs: number | null;
    decodingSpeed: number | null;
    stopReason: string | null;
  } | null;
  error: string | null;
}

class LlamaService {
  private status: LlamaServiceStatus = {
    isAvailable: false,
    isLoaded: false,
    currentModel: null,
    backend: null,
    lastProfile: null,
    error: null,
  };

  async checkAvailability(): Promise<boolean> {
    if (Platform.OS === "web") {
      this.status.error = "Web platform not supported for local AI";
      return false;
    }

    if (Platform.OS === "android") {
      try {
        const module = loadNexaModule();
        if (!module) {
          this.status.error = "Nexa Android module not installed. Build a development build to enable local AI.";
          this.status.isAvailable = false;
          return false;
        }

        const available = await module.isAvailable();
        if (!available) {
          this.status.error = "Nexa SDK requires an arm64 Android environment.";
          this.status.isAvailable = false;
          return false;
        }

        await module.initialize();
        this.status.isAvailable = true;
        this.status.backend = null;
        this.status.lastProfile = null;
        this.status.error = null;
        return true;
      } catch (error) {
        this.status.error = `Nexa SDK initialization failed: ${error instanceof Error ? error.message : String(error)}`;
        this.status.isAvailable = false;
        return false;
      }
    }

    try {
      const llama = await loadLlamaRn();
      if (!llama) {
        this.status.error = "llama.rn native module not installed. Build a development build to enable local AI.";
        return false;
      }

      this.status.isAvailable = true;
      return true;
    } catch (error) {
      this.status.error = "llama.rn native module not available";
      return false;
    }
  }

  async loadModel(model: LocalModelConfig): Promise<boolean> {
    const available = await this.checkAvailability();
    if (!available) return false;

    if (Platform.OS === "android") {
      const module = loadNexaModule();
      if (!module) {
        this.status.error = "Nexa Android module not available";
        return false;
      }

      try {
        const modelPath = getEffectiveModelPath(model);
        const nexaModelName = model.nexaModelName || null;
        const result = await module.loadModel(modelPath, model.id, 2048, nexaModelName);
        if (!result.success) {
          this.status.error = result.error || "Failed to load model with Nexa SDK";
          this.status.isLoaded = false;
          return false;
        }

        this.status.isLoaded = true;
        this.status.currentModel = model.id;
        this.status.backend = result.backend || null;
        this.status.lastProfile = null;
        this.status.error = null;
        return true;
      } catch (error) {
        this.status.error = `Failed to load model: ${error instanceof Error ? error.message : String(error)}`;
        this.status.isLoaded = false;
        return false;
      }
    }

    const llama = await loadLlamaRn();
    if (!llama) return false;

    try {
      if (currentContext) {
        await currentContext.release();
        currentContext = null;
      }

      const modelPath = getEffectiveModelPath(model);
      
      currentContext = await llama.initLlama({
        model: modelPath,
        n_ctx: 2048,
        n_batch: 512,
        n_gpu_layers: Platform.OS === "ios" ? 32 : 0,
        use_mlock: true,
      });

      this.status.isLoaded = true;
      this.status.currentModel = model.id;
      this.status.backend = Platform.OS === "ios" ? "llama-rn-metal" : "llama-rn-cpu";
      this.status.lastProfile = null;
      this.status.error = null;
      
      return true;
    } catch (error) {
      this.status.error = `Failed to load model: ${error instanceof Error ? error.message : String(error)}`;
      this.status.isLoaded = false;
      return false;
    }
  }

  async generate(options: GenerateOptions): Promise<string> {
    const { messages, maxTokens = 512, temperature = 0.7, onToken } = options;

    if (Platform.OS === "android") {
      const module = loadNexaModule();
      if (!module) {
        throw new Error("Nexa Android module is not available");
      }
      if (!this.status.isLoaded) {
        throw new Error("No model loaded. Please load a model first.");
      }

      try {
        const trimmed = trimMessagesForLocalAi(messages);
        const response = await module.generate(trimmed, maxTokens, temperature);
        const text = response.text || "";
        this.status.backend = response.backend || this.status.backend;
        this.status.lastProfile = {
          ttftMs: typeof response.ttftMs === "number" ? response.ttftMs : null,
          decodeTimeMs: typeof response.decodeTimeMs === "number" ? response.decodeTimeMs : null,
          decodingSpeed: typeof response.decodingSpeed === "number" ? response.decodingSpeed : null,
          stopReason: typeof response.stopReason === "string" ? response.stopReason : null,
        };
        if (this.status.lastProfile.decodingSpeed != null || this.status.lastProfile.ttftMs != null) {
          console.log(
            `[Axyl][LocalAI] backend=${this.status.backend || "unknown"} ttftMs=${this.status.lastProfile.ttftMs ?? "?"} tok/s=${this.status.lastProfile.decodingSpeed ?? "?"} stop=${this.status.lastProfile.stopReason ?? "?"}`
          );
        }
        if (onToken && text) {
          onToken(text);
        }
        return text;
      } catch (error) {
        throw new Error(`Generation failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (!currentContext) {
      throw new Error("No model loaded. Please load a model first.");
    }

    try {
      const result = await currentContext.completion(
        {
          messages,
          n_predict: maxTokens,
          temperature,
          stop: ["</s>", "<|end|>", "<|eot_id|>", "<|im_end|>"],
        },
        onToken
          ? (data: { token: string }) => {
              onToken(data.token);
            }
          : undefined
      );

      return result.text || "";
    } catch (error) {
      throw new Error(`Generation failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async unloadModel(): Promise<void> {
    if (Platform.OS === "android") {
      const module = loadNexaModule();
      if (module) {
        await module.unloadModel();
      }
      this.status.isLoaded = false;
      this.status.currentModel = null;
      this.status.backend = null;
      this.status.lastProfile = null;
      return;
    }

    if (currentContext) {
      await currentContext.release();
      currentContext = null;
      this.status.isLoaded = false;
      this.status.currentModel = null;
      this.status.backend = null;
      this.status.lastProfile = null;
    }
  }

  getStatus(): LlamaServiceStatus {
    return { ...this.status };
  }
}

export const llamaService = new LlamaService();
