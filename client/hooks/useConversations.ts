import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";
import type { Conversation, ConversationWithMessages, Model } from "@/types/chat";

export function useConversations() {
  const { user } = useAuth();
  const userId = user?.id;
  
  return useQuery<Conversation[]>({
    queryKey: ["/api/conversations", { userId }],
    queryFn: async () => {
      if (!userId) return [];
      const res = await fetch(`${getApiUrl()}/api/conversations?userId=${userId}`);
      if (!res.ok) throw new Error("Failed to fetch conversations");
      return res.json();
    },
    enabled: !!userId,
    staleTime: 1000 * 60 * 2,
    placeholderData: (prev) => prev,
  });
}

export function useConversation(id: number | null) {
  const { user } = useAuth();
  const userId = user?.id;
  
  return useQuery<ConversationWithMessages>({
    queryKey: ["/api/conversations", id, { userId }],
    queryFn: async () => {
      const url = userId 
        ? `${getApiUrl()}/api/conversations/${id}?userId=${userId}`
        : `${getApiUrl()}/api/conversations/${id}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch conversation");
      return res.json();
    },
    enabled: id !== null,
    staleTime: 1000 * 30,
  });
}

export function useModels() {
  return useQuery<Model[]>({
    queryKey: ["/api/models"],
  });
}

export function useCreateConversation() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  
  return useMutation({
    mutationFn: async ({ title, model }: { title?: string; model?: string }) => {
      const res = await apiRequest("POST", "/api/conversations", { title, model, userId: user?.id });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });
}

export function useUpdateConversation() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: number; title?: string; isPinned?: boolean; model?: string }) => {
      const res = await apiRequest("PATCH", `/api/conversations/${id}`, { ...data, userId: user?.id });
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", variables.id] });
    },
  });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  
  return useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/conversations/${id}?userId=${user?.id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });
}

interface SendMessageParams {
  conversationId: number;
  content: string;
  model?: string;
  imageModel?: string;
  videoModel?: string;
  webSearchEnabled?: boolean;
  userId?: string;
  attachments?: string;
  customSystemPrompt?: string;
}

interface SendMessageResponse {
  userMessage: { conversationId: number; role: string; content: string };
  assistantMessage: { id: number; conversationId: number; role: string; content: string };
  actionType: "text" | "image" | "web_search" | "video" | "video_pending";
  imageUrl?: string;
  sources?: Array<{ title: string; url: string }>;
  progressSteps?: string[];
  modelUsed?: string;
  operationName?: string;
  videoMessageId?: number;
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ conversationId, content, model, imageModel, videoModel, webSearchEnabled, userId, attachments, customSystemPrompt }: SendMessageParams): Promise<SendMessageResponse> => {
      const res = await apiRequest("POST", `/api/conversations/${conversationId}/messages`, { 
        content, 
        model, 
        imageModel,
        videoModel,
        webSearchEnabled,
        attachments,
        userId,
        customSystemPrompt,
      });
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", variables.conversationId] });
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });
}

export function useImportChatGPT() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ data, userId, extractMemories = true }: { data: unknown; userId: string; extractMemories?: boolean }) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15 * 60 * 1000);
      try {
        const baseUrl = getApiUrl();
        const url = new URL("/api/import-chatgpt", baseUrl);
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data, userId, extractMemories }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const text = (await res.text()) || res.statusText;
          throw new Error(`${res.status}: ${text}`);
        }
        return res.json();
      } catch (err: any) {
        if (err.name === "AbortError") {
          throw new Error("Import timed out. The file may be too large. Try a smaller export.");
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });
}

interface SummarizeResponse {
  success: boolean;
  summarizedCount?: number;
  remainingCount?: number;
  messages?: Array<{ id: number; conversationId: number; role: string; content: string }>;
  message?: string;
}

export function useSummarizeConversation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ conversationId, model }: { conversationId: number; model?: string }): Promise<SummarizeResponse> => {
      const res = await apiRequest("POST", `/api/conversations/${conversationId}/summarize`, { model });
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", variables.conversationId] });
    },
  });
}
