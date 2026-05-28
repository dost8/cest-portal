import { User } from "next-auth";

export interface ChatUser {
  id: string;
  name: string;
  avatar?: string | null;
  email?: string;
  role?: string;
  lastActiveAt?: string | Date;
}

export interface Attachment {
  id: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize?: number;
}

export interface MessageReaction {
  id: string;
  emoji: string;
  userId: string;
  createdAt?: string;
  messageId?: string;
  user: {
    id?: string;
    name: string;
    avatar?: string | null;
  };
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string | null;
  createdAt: string; // ISO string
  updatedAt?: string;
  deleted?: boolean;
  isPinned?: boolean;
  sender: {
    id: string;
    name: string;
    avatar?: string | null;
  };
  attachments: Attachment[];
  reactions: MessageReaction[];
  replyTo?: {
    id: string;
    content: string | null;
    sender: {
      name: string;
    };
  };
  status?: "sending" | "sent" | "error";
}

export interface Conversation {
  id: string;
  type: "DIRECT" | "GROUP";
  name?: string;
  participants: {
    user: ChatUser;
    lastReadAt?: string;
  }[];
  messages: Message[]; // usually just the last one
  lastMessageAt: string;
}
