import { Platform } from "react-native";
import { getModelPath, LocalModelConfig } from "./localLLM";

let llamaRn: typeof import("llama.rn") | null = null;
let llamaLoadFailed = false;
let currentContext: any = null;

async function loadLlamaRn() {
  if (llamaRn) return llamaRn;
  if (llamaLoadFailed) return null;
  
  try {
    llamaRn = await import("llama.rn");
    return llamaRn;
  } catch (error) {
    console.log("llama.rn not available - native module required");
    llamaLoadFailed = true;
    return null;
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GenerateOptions {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  onToken?: (token: string) => void;
}

export interface LlamaServiceStatus {
  isAvailable: boolean;
  isLoaded: boolean;
  currentModel: string | null;
  error: string | null;
}

class LlamaService {
  private status: LlamaServiceStatus = {
    isAvailable: false,
    isLoaded: false,
    currentModel: null,
    error: null,
  };

  async checkAvailability(): Promise<boolean> {
    if (Platform.OS === "web") {
      this.status.error = "Web platform not supported for local AI";
      return false;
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

    const llama = await loadLlamaRn();
    if (!llama) return false;

    try {
      if (currentContext) {
        await currentContext.release();
        currentContext = null;
      }

      const modelPath = getModelPath(model.filename);
      
      currentContext = await llama.initLlama({
        model: modelPath,
        n_ctx: 2048,
        n_batch: 512,
        n_gpu_layers: Platform.OS === "ios" ? 32 : 0,
        use_mlock: true,
      });

      this.status.isLoaded = true;
      this.status.currentModel = model.id;
      this.status.error = null;
      
      return true;
    } catch (error) {
      this.status.error = `Failed to load model: ${error instanceof Error ? error.message : String(error)}`;
      this.status.isLoaded = false;
      return false;
    }
  }

  async generate(options: GenerateOptions): Promise<string> {
    if (!currentContext) {
      throw new Error("No model loaded. Please load a model first.");
    }

    const { messages, maxTokens = 512, temperature = 0.7, onToken } = options;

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
    if (currentContext) {
      await currentContext.release();
      currentContext = null;
      this.status.isLoaded = false;
      this.status.currentModel = null;
    }
  }

  getStatus(): LlamaServiceStatus {
    return { ...this.status };
  }
}

export const llamaService = new LlamaService();
