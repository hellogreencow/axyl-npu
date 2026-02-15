import { useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  LOCAL_MODELS,
  LocalModelConfig,
  isModelDownloaded,
  downloadModel,
  deleteModel,
  DownloadProgress,
  isLocalModelSupported,
  getLocalModelUnavailableReason,
} from "@/lib/localLLM";
import { llamaService, LlamaServiceStatus, ChatMessage } from "@/lib/llamaService";

const SELECTED_LOCAL_MODEL_KEY = "@jarvis/selected_local_model";

export interface UseLocalModelsReturn {
  models: LocalModelConfig[];
  downloadedModels: LocalModelConfig[];
  selectedModel: LocalModelConfig | null;
  isSupported: boolean;
  unsupportedReason: string | null;
  serviceStatus: LlamaServiceStatus;
  downloadProgress: Record<string, DownloadProgress>;
  isDownloading: Record<string, boolean>;
  refreshDownloadedModels: () => Promise<void>;
  downloadModelById: (modelId: string) => Promise<void>;
  deleteModelById: (modelId: string) => Promise<void>;
  selectModel: (modelId: string) => Promise<boolean>;
  loadSelectedModel: () => Promise<boolean>;
  generate: (messages: ChatMessage[], onToken?: (token: string) => void) => Promise<string>;
  unloadModel: () => Promise<void>;
}

export function useLocalModels(): UseLocalModelsReturn {
  const [downloadedModels, setDownloadedModels] = useState<LocalModelConfig[]>([]);
  const [selectedModel, setSelectedModel] = useState<LocalModelConfig | null>(null);
  const [serviceStatus, setServiceStatus] = useState<LlamaServiceStatus>(llamaService.getStatus());
  const [downloadProgress, setDownloadProgress] = useState<Record<string, DownloadProgress>>({});
  const [isDownloading, setIsDownloading] = useState<Record<string, boolean>>({});
  
  const isSupported = isLocalModelSupported();
  const unsupportedReason = isSupported ? null : getLocalModelUnavailableReason();

  const refreshDownloadedModels = useCallback(async () => {
    const downloaded: LocalModelConfig[] = [];
    for (const model of LOCAL_MODELS) {
      if (await isModelDownloaded(model)) {
        downloaded.push(model);
      }
    }
    setDownloadedModels(downloaded);
  }, []);

  const loadSelectedModelFromStorage = useCallback(async () => {
    try {
      const storedId = await AsyncStorage.getItem(SELECTED_LOCAL_MODEL_KEY);
      if (storedId) {
        const model = LOCAL_MODELS.find((m) => m.id === storedId);
        if (model && await isModelDownloaded(model)) {
          setSelectedModel(model);
        }
      }
    } catch (error) {
      console.error("Failed to load selected model from storage:", error);
    }
  }, []);

  useEffect(() => {
    refreshDownloadedModels();
    const initModel = async () => {
      await loadSelectedModelFromStorage();
      const available = await llamaService.checkAvailability();
      setServiceStatus(llamaService.getStatus());
      if (available) {
        const storedId = await AsyncStorage.getItem(SELECTED_LOCAL_MODEL_KEY);
        if (storedId) {
          const model = LOCAL_MODELS.find((m) => m.id === storedId);
          if (model && await isModelDownloaded(model)) {
            await llamaService.loadModel(model);
            setServiceStatus(llamaService.getStatus());
          }
        }
      }
    };
    initModel();
  }, [refreshDownloadedModels, loadSelectedModelFromStorage]);

  const downloadModelById = useCallback(async (modelId: string) => {
    const model = LOCAL_MODELS.find((m) => m.id === modelId);
    if (!model) throw new Error("Model not found");

    setIsDownloading((prev) => ({ ...prev, [modelId]: true }));
    setDownloadProgress((prev) => ({ ...prev, [modelId]: { totalBytes: 0, downloadedBytes: 0, percentage: 0 } }));

    try {
      await downloadModel(model, (progress) => {
        setDownloadProgress((prev) => ({ ...prev, [modelId]: progress }));
      });
      await refreshDownloadedModels();
      
      if (!selectedModel) {
        await selectModel(modelId);
      }
    } finally {
      setIsDownloading((prev) => ({ ...prev, [modelId]: false }));
    }
  }, [refreshDownloadedModels, selectedModel]);

  const deleteModelById = useCallback(async (modelId: string) => {
    const model = LOCAL_MODELS.find((m) => m.id === modelId);
    if (!model) throw new Error("Model not found");

    if (selectedModel?.id === modelId) {
      await llamaService.unloadModel();
      setSelectedModel(null);
      await AsyncStorage.removeItem(SELECTED_LOCAL_MODEL_KEY);
    }

    await deleteModel(model);
    await refreshDownloadedModels();
    setServiceStatus(llamaService.getStatus());
  }, [refreshDownloadedModels, selectedModel]);

  const selectModel = useCallback(async (modelId: string): Promise<boolean> => {
    const model = LOCAL_MODELS.find((m) => m.id === modelId);
    if (!model) throw new Error("Model not found");

    setSelectedModel(model);
    await AsyncStorage.setItem(SELECTED_LOCAL_MODEL_KEY, modelId);

    try {
      const success = await llamaService.loadModel(model);
      setServiceStatus(llamaService.getStatus());
      return success;
    } catch (error) {
      setServiceStatus(llamaService.getStatus());
      return false;
    }
  }, []);

  const loadSelectedModel = useCallback(async (): Promise<boolean> => {
    if (!selectedModel) return false;
    
    const success = await llamaService.loadModel(selectedModel);
    setServiceStatus(llamaService.getStatus());
    return success;
  }, [selectedModel]);

  const generate = useCallback(async (
    messages: ChatMessage[],
    onToken?: (token: string) => void
  ): Promise<string> => {
    const result = await llamaService.generate({ messages, onToken });
    setServiceStatus(llamaService.getStatus());
    return result;
  }, []);

  const unloadModel = useCallback(async () => {
    await llamaService.unloadModel();
    setServiceStatus(llamaService.getStatus());
  }, []);

  return {
    models: LOCAL_MODELS,
    downloadedModels,
    selectedModel,
    isSupported,
    unsupportedReason,
    serviceStatus,
    downloadProgress,
    isDownloading,
    refreshDownloadedModels,
    downloadModelById,
    deleteModelById,
    selectModel,
    loadSelectedModel,
    generate,
    unloadModel,
  };
}
