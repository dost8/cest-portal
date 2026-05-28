import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Message } from "@/components/chat/types";

const MAX_PERSISTED_CONVERSATIONS = 20;
const MAX_PERSISTED_MESSAGES_PER_CONVERSATION = 100;

function trimPersistedMessages(messages: Record<string, Message[]>) {
  const entries = Object.entries(messages)
    .map(
      ([conversationId, conversationMessages]) =>
        [
          conversationId,
          [...conversationMessages]
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            )
            .slice(0, MAX_PERSISTED_MESSAGES_PER_CONVERSATION)
            .sort(
              (a, b) =>
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime(),
            ),
        ] as const,
    )
    .sort((a, b) => {
      const aLast = a[1][a[1].length - 1];
      const bLast = b[1][b[1].length - 1];
      return (
        new Date(bLast?.createdAt || 0).getTime() -
        new Date(aLast?.createdAt || 0).getTime()
      );
    })
    .slice(0, MAX_PERSISTED_CONVERSATIONS);

  return Object.fromEntries(entries);
}

interface ChatState {
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;

  messages: Record<string, Message[]>;
  setMessages: (conversationId: string, messages: Message[]) => void;
  addMessage: (conversationId: string, message: Message) => void;
  updateMessage: (
    conversationId: string,
    messageId: string,
    updates: Partial<Message>,
  ) => void;
  replaceTempMessage: (
    conversationId: string,
    tempId: string,
    realMessage: Message,
  ) => void;
  removeMessage: (conversationId: string, messageId: string) => void;

  typingUsers: Record<string, Set<string>>;
  setTyping: (
    conversationId: string,
    userId: string,
    isTyping: boolean,
  ) => void;

  drafts: Record<string, string>;
  setDraft: (conversationId: string, content: string) => void;

  replyTo: Message | null;
  setReplyTo: (message: Message | null) => void;

  editingMessage: Message | null;
  setEditingMessage: (message: Message | null) => void;

  selectedFiles: File[];
  setSelectedFiles: (files: File[]) => void;
  addSelectedFiles: (files: File[]) => void;
  removeSelectedFile: (index: number) => void;

  isSending: boolean;
  setIsSending: (isSending: boolean) => void;

  isLoading: boolean;
  setIsLoading: (isLoading: boolean) => void;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      activeConversationId: null,
      setActiveConversationId: (id) => set({ activeConversationId: id }),

      messages: {},
      setMessages: (conversationId, newMessages) =>
        set((state) => ({
          messages: {
            ...state.messages,
            [conversationId]: newMessages,
          },
        })),
      addMessage: (conversationId, message) =>
        set((state) => {
          const currentMessages = state.messages[conversationId] || [];
          if (currentMessages.some((m) => m.id === message.id)) return state;

          const newMessages = [...currentMessages, message].sort(
            (a, b) =>
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
          );

          return {
            messages: {
              ...state.messages,
              [conversationId]: newMessages,
            },
          };
        }),
      updateMessage: (conversationId, messageId, updates) =>
        set((state) => {
          const currentMessages = state.messages[conversationId] || [];
          return {
            messages: {
              ...state.messages,
              [conversationId]: currentMessages.map((m) =>
                m.id === messageId ? { ...m, ...updates } : m,
              ),
            },
          };
        }),
      replaceTempMessage: (conversationId, tempId, realMessage) =>
        set((state) => {
          const currentMessages = state.messages[conversationId] || [];
          const tempIndex = currentMessages.findIndex((m) => m.id === tempId);

          if (tempIndex === -1) {
            if (currentMessages.some((m) => m.id === realMessage.id))
              return state;
            return {
              messages: {
                ...state.messages,
                [conversationId]: [...currentMessages, realMessage].sort(
                  (a, b) =>
                    new Date(a.createdAt).getTime() -
                    new Date(b.createdAt).getTime(),
                ),
              },
            };
          }

          // Drop optimistic temp when realtime already inserted the real message.
          if (currentMessages.some((m) => m.id === realMessage.id)) {
            return {
              messages: {
                ...state.messages,
                [conversationId]: currentMessages.filter(
                  (m) => m.id !== tempId,
                ),
              },
            };
          }

          const newMessages = [...currentMessages];
          newMessages[tempIndex] = realMessage;

          return {
            messages: {
              ...state.messages,
              [conversationId]: newMessages,
            },
          };
        }),
      removeMessage: (conversationId, messageId) =>
        set((state) => {
          const currentMessages = state.messages[conversationId] || [];
          return {
            messages: {
              ...state.messages,
              [conversationId]: currentMessages.filter(
                (m) => m.id !== messageId,
              ),
            },
          };
        }),

      typingUsers: {},
      setTyping: (conversationId, userId, isTyping) =>
        set((state) => {
          const currentTyping = new Set(
            state.typingUsers[conversationId] || [],
          );
          if (isTyping) {
            currentTyping.add(userId);
          } else {
            currentTyping.delete(userId);
          }
          return {
            typingUsers: {
              ...state.typingUsers,
              [conversationId]: currentTyping,
            },
          };
        }),

      drafts: {},
      setDraft: (conversationId, content) =>
        set((state) => ({
          drafts: {
            ...state.drafts,
            [conversationId]: content,
          },
        })),

      replyTo: null,
      setReplyTo: (message) => set({ replyTo: message }),

      editingMessage: null,
      setEditingMessage: (message) => set({ editingMessage: message }),

      selectedFiles: [],
      setSelectedFiles: (files) => set({ selectedFiles: files }),
      addSelectedFiles: (files) =>
        set((state) => ({ selectedFiles: [...state.selectedFiles, ...files] })),
      removeSelectedFile: (index) =>
        set((state) => ({
          selectedFiles: state.selectedFiles.filter((_, i) => i !== index),
        })),

      isSending: false,
      setIsSending: (isSending) => set({ isSending }),

      isLoading: false,
      setIsLoading: (isLoading) => set({ isLoading }),
    }),
    {
      name: "chat-storage",
      partialize: (state) => ({
        // Persist a bounded cache, not full chat history.
        messages: trimPersistedMessages(state.messages),
        activeConversationId: state.activeConversationId,
        drafts: state.drafts,
      }),
    },
  ),
);
