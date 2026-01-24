export interface Conversation {
  id: number;
  title: string;
  model: string | null;
  isPinned: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export interface MessageAttachment {
  url: string;
  name: string;
  type: string;
  size: number;
}

export interface Message {
  id: number;
  conversationId: number;
  role: "user" | "assistant";
  content: string;
  attachments?: string | null;
  createdAt: string;
}

export interface ConversationWithMessages extends Conversation {
  messages: Message[];
}

export interface Model {
  id: string;
  name: string;
  provider: string;
  contextLength?: number;
  pricing?: {
    prompt: number;
    completion: number;
  };
}
