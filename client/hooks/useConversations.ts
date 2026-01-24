import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import type { Conversation, ConversationWithMessages, Model } from "@/types/chat";

export function useConversations() {
  return useQuery<Conversation[]>({
    queryKey: ["/api/conversations"],
  });
}

export function useConversation(id: number | null) {
  return useQuery<ConversationWithMessages>({
    queryKey: ["/api/conversations", id],
    enabled: id !== null,
  });
}

export function useModels() {
  return useQuery<Model[]>({
    queryKey: ["/api/models"],
  });
}

export function useCreateConversation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ title, model }: { title?: string; model?: string }) => {
      const res = await apiRequest("POST", "/api/conversations", { title, model });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });
}

export function useUpdateConversation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: number; title?: string; isPinned?: boolean; model?: string }) => {
      const res = await apiRequest("PATCH", `/api/conversations/${id}`, data);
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
  
  return useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/conversations/${id}`);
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
  webSearchEnabled?: boolean;
  chainOfThought?: boolean;
}

interface SendMessageResponse {
  userMessage: { conversationId: number; role: string; content: string };
  assistantMessage: { id: number; conversationId: number; role: string; content: string };
  actionType: "text" | "image" | "image_offer" | "web_search";
  imageUrl?: string;
  sources?: Array<{ title: string; url: string }>;
  progressSteps?: string[];
  thinking?: string | null;
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ conversationId, content, model, imageModel, webSearchEnabled, chainOfThought }: SendMessageParams): Promise<SendMessageResponse> => {
      const res = await apiRequest("POST", `/api/conversations/${conversationId}/messages`, { 
        content, 
        model, 
        imageModel,
        webSearchEnabled,
        chainOfThought,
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
    mutationFn: async (data: unknown[]) => {
      const res = await apiRequest("POST", "/api/import-chatgpt", { data });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/conversations"] });
    },
  });
}
