import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

export interface LocalModelConfig {
  id: string;
  name: string;
  size: string;
  ramRequired: number;
  downloadUrl: string;
  filename: string;
  description: string;
}

export const LOCAL_MODELS: LocalModelConfig[] = [
  {
    id: "qwen2.5-0.5b",
    name: "Qwen 2.5 0.5B",
    size: "400MB",
    ramRequired: 2,
    downloadUrl: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    filename: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    description: "Ultra-light model for basic devices",
  },
  {
    id: "qwen2.5-1.5b",
    name: "Qwen 2.5 1.5B",
    size: "1.1GB",
    ramRequired: 4,
    downloadUrl: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
    filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    description: "Good balance of size and capability",
  },
  {
    id: "llama3.2-1b",
    name: "Llama 3.2 1B",
    size: "800MB",
    ramRequired: 3,
    downloadUrl: "https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf",
    filename: "llama-3.2-1b-instruct-q4_k_m.gguf",
    description: "Meta's compact instruction model",
  },
  {
    id: "llama3.2-3b",
    name: "Llama 3.2 3B",
    size: "2.0GB",
    ramRequired: 6,
    downloadUrl: "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
    filename: "llama-3.2-3b-instruct-q4_k_m.gguf",
    description: "High quality reasoning for capable devices",
  },
  {
    id: "gemma2-2b",
    name: "Gemma 2 2B",
    size: "1.6GB",
    ramRequired: 4,
    downloadUrl: "https://huggingface.co/bartowski/gemma-2-2b-it-GGUF/resolve/main/gemma-2-2b-it-Q4_K_M.gguf",
    filename: "gemma-2-2b-it-q4_k_m.gguf",
    description: "Google's efficient model",
  },
  {
    id: "phi3-mini",
    name: "Phi-3 Mini 3.8B",
    size: "2.4GB",
    ramRequired: 6,
    downloadUrl: "https://huggingface.co/microsoft/Phi-3-mini-4k-instruct-gguf/resolve/main/Phi-3-mini-4k-instruct-q4.gguf",
    filename: "phi-3-mini-4k-instruct-q4.gguf",
    description: "Microsoft's powerful compact model",
  },
];

export function getModelsDir(): string {
  return `${FileSystem.documentDirectory}models/`;
}

export function getModelPath(filename: string): string {
  return `${getModelsDir()}${filename}`;
}

export async function ensureModelsDir(): Promise<void> {
  const dir = getModelsDir();
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

export async function isModelDownloaded(model: LocalModelConfig): Promise<boolean> {
  const path = getModelPath(model.filename);
  const info = await FileSystem.getInfoAsync(path);
  return info.exists;
}

export async function getDownloadedModels(): Promise<LocalModelConfig[]> {
  const downloaded: LocalModelConfig[] = [];
  for (const model of LOCAL_MODELS) {
    if (await isModelDownloaded(model)) {
      downloaded.push(model);
    }
  }
  return downloaded;
}

export interface DownloadProgress {
  totalBytes: number;
  downloadedBytes: number;
  percentage: number;
}

export async function downloadModel(
  model: LocalModelConfig,
  onProgress?: (progress: DownloadProgress) => void
): Promise<string> {
  await ensureModelsDir();
  const path = getModelPath(model.filename);
  
  const callback = onProgress
    ? (downloadProgress: FileSystem.DownloadProgressData) => {
        onProgress({
          totalBytes: downloadProgress.totalBytesExpectedToWrite,
          downloadedBytes: downloadProgress.totalBytesWritten,
          percentage: downloadProgress.totalBytesExpectedToWrite > 0
            ? (downloadProgress.totalBytesWritten / downloadProgress.totalBytesExpectedToWrite) * 100
            : 0,
        });
      }
    : undefined;

  const downloadResumable = FileSystem.createDownloadResumable(
    model.downloadUrl,
    path,
    {},
    callback
  );

  const result = await downloadResumable.downloadAsync();
  if (!result?.uri) {
    throw new Error("Download failed");
  }
  
  return result.uri;
}

export async function deleteModel(model: LocalModelConfig): Promise<void> {
  const path = getModelPath(model.filename);
  const info = await FileSystem.getInfoAsync(path);
  if (info.exists) {
    await FileSystem.deleteAsync(path);
  }
}

export function getRecommendedModel(deviceRamGB: number): LocalModelConfig {
  const sorted = [...LOCAL_MODELS].sort((a, b) => b.ramRequired - a.ramRequired);
  for (const model of sorted) {
    if (model.ramRequired <= deviceRamGB) {
      return model;
    }
  }
  return LOCAL_MODELS[0];
}

export function isLocalModelSupported(): boolean {
  return Platform.OS === "ios" || Platform.OS === "android";
}

export function getLocalModelUnavailableReason(): string {
  if (Platform.OS === "web") {
    return "Local AI models require a native app. Run this app in Expo Go or build a standalone app to use on-device AI.";
  }
  return "Local AI models require building the app with native dependencies. Create a development build to enable offline AI.";
}
