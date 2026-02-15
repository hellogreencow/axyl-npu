import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

export interface NpuModelFile {
  url: string;
  filename: string;
  size: number;
}

export interface LocalModelConfig {
  id: string;
  name: string;
  size: string;
  ramRequired: number;
  downloadUrl: string;
  filename: string;
  description: string;
  isNpuOptimized?: boolean;
  nexaModelName?: string;
  modelDir?: string;
  entryFile?: string;
  npuFiles?: NpuModelFile[];
}

const HF_RESOLVE = "https://huggingface.co";

export const LOCAL_MODELS: LocalModelConfig[] = [
  // ── Nexa NPU-optimized models (Qualcomm Hexagon NPU) ──────────────
  {
    id: "lfm2-1.2b-npu",
    name: "LFM2 1.2B  NPU",
    size: "1.2GB",
    ramRequired: 3,
    downloadUrl: "",
    filename: "",
    description: "Liquid AI - fastest on-device model, Qualcomm Hexagon NPU accelerated",
    isNpuOptimized: true,
    nexaModelName: "liquid-v2",
    modelDir: "LFM2-1.2B-npu",
    entryFile: "files-1-2.nexa",
    npuFiles: [
      { url: `${HF_RESOLVE}/NexaAI/LFM2-1.2B-npu-mobile/resolve/main/nexa.manifest`, filename: "nexa.manifest", size: 79 },
      { url: `${HF_RESOLVE}/NexaAI/LFM2-1.2B-npu-mobile/resolve/main/files-1-2.nexa`, filename: "files-1-2.nexa", size: 576 },
      { url: `${HF_RESOLVE}/NexaAI/LFM2-1.2B-npu-mobile/resolve/main/files-2-2.nexa`, filename: "files-2-2.nexa", size: 4_732_442 },
      { url: `${HF_RESOLVE}/NexaAI/LFM2-1.2B-npu-mobile/resolve/main/weights-1-2.nexa`, filename: "weights-1-2.nexa", size: 730_395_396 },
      { url: `${HF_RESOLVE}/NexaAI/LFM2-1.2B-npu-mobile/resolve/main/weights-2-2.nexa`, filename: "weights-2-2.nexa", size: 536_871_076 },
    ],
  },
  {
    id: "llama3.2-3b-npu",
    name: "Llama 3.2 3B  NPU Turbo",
    size: "3.3GB",
    ramRequired: 6,
    downloadUrl: "",
    filename: "",
    description: "Meta Llama - high quality reasoning, Qualcomm Hexagon NPU accelerated",
    isNpuOptimized: true,
    nexaModelName: "llama3-3b",
    modelDir: "Llama3.2-3B-NPU-Turbo",
    entryFile: "files-1-2.nexa",
    npuFiles: [
      { url: `${HF_RESOLVE}/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile/resolve/main/nexa.manifest`, filename: "nexa.manifest", size: 79 },
      { url: `${HF_RESOLVE}/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile/resolve/main/files-1-2.nexa`, filename: "files-1-2.nexa", size: 9_085_673 },
      { url: `${HF_RESOLVE}/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile/resolve/main/files-2-2.nexa`, filename: "files-2-2.nexa", size: 575 },
      { url: `${HF_RESOLVE}/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile/resolve/main/weights-1-3.nexa`, filename: "weights-1-3.nexa", size: 683_548_140 },
      { url: `${HF_RESOLVE}/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile/resolve/main/weights-2-3.nexa`, filename: "weights-2-3.nexa", size: 1_157_792_436 },
      { url: `${HF_RESOLVE}/NexaAI/Llama3.2-3B-NPU-Turbo-NPU-mobile/resolve/main/weights-3-3.nexa`, filename: "weights-3-3.nexa", size: 1_576_009_892 },
    ],
  },
  // ── GGUF models (Hexagon NPU via GGML backend, CPU fallback) ──────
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

export function getNpuModelDir(model: LocalModelConfig): string {
  return `${getModelsDir()}${model.modelDir}/`;
}

export function getNpuModelEntryPath(model: LocalModelConfig): string {
  return `${getNpuModelDir(model)}${model.entryFile}`;
}

export function getEffectiveModelPath(model: LocalModelConfig): string {
  if (model.isNpuOptimized && model.modelDir && model.entryFile) {
    return getNpuModelEntryPath(model);
  }
  return getModelPath(model.filename);
}

export async function ensureModelsDir(): Promise<void> {
  const dir = getModelsDir();
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

export async function isModelDownloaded(model: LocalModelConfig): Promise<boolean> {
  if (model.isNpuOptimized && model.npuFiles && model.modelDir && model.entryFile) {
    const entryPath = getNpuModelEntryPath(model);
    const entryInfo = await FileSystem.getInfoAsync(entryPath);
    if (!entryInfo.exists) return false;
    const lastFile = model.npuFiles[model.npuFiles.length - 1];
    const lastPath = `${getNpuModelDir(model)}${lastFile.filename}`;
    const lastInfo = await FileSystem.getInfoAsync(lastPath);
    return lastInfo.exists;
  }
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

  if (model.isNpuOptimized && model.npuFiles && model.modelDir && model.entryFile) {
    return downloadNpuModel(model, onProgress);
  }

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

async function downloadNpuModel(
  model: LocalModelConfig,
  onProgress?: (progress: DownloadProgress) => void
): Promise<string> {
  const dir = getNpuModelDir(model);
  const dirInfo = await FileSystem.getInfoAsync(dir);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }

  const files = model.npuFiles!;
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  let cumulativeDownloaded = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const filePath = `${dir}${file.filename}`;

    const existingInfo = await FileSystem.getInfoAsync(filePath);
    if (existingInfo.exists && (existingInfo as any).size >= file.size) {
      cumulativeDownloaded += file.size;
      onProgress?.({
        totalBytes,
        downloadedBytes: cumulativeDownloaded,
        percentage: (cumulativeDownloaded / totalBytes) * 100,
      });
      continue;
    }

    const baseForThisFile = cumulativeDownloaded;
    const callback = onProgress
      ? (dp: FileSystem.DownloadProgressData) => {
          const current = baseForThisFile + dp.totalBytesWritten;
          onProgress({
            totalBytes,
            downloadedBytes: current,
            percentage: (current / totalBytes) * 100,
          });
        }
      : undefined;

    const dl = FileSystem.createDownloadResumable(file.url, filePath, {}, callback);
    const result = await dl.downloadAsync();
    if (!result?.uri) {
      throw new Error(`Failed to download ${file.filename}`);
    }
    cumulativeDownloaded += file.size;
  }

  return getNpuModelEntryPath(model);
}

export async function deleteModel(model: LocalModelConfig): Promise<void> {
  if (model.isNpuOptimized && model.modelDir) {
    const dir = getNpuModelDir(model);
    const info = await FileSystem.getInfoAsync(dir);
    if (info.exists) {
      await FileSystem.deleteAsync(dir, { idempotent: true });
    }
    return;
  }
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
