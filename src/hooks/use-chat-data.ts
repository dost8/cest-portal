import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { supabaseClient } from "@/lib/supabase-client";
import { useChatStore } from "@/stores/use-chat-store";
import { Message } from "@/components/chat/types";
import { DEFAULT_CHAT_PREFERENCES } from "@/lib/chat-preferences";
import { logger } from "@/lib/logger";
import { playChatSound } from "@/lib/chat-sounds";

const EMPTY_MESSAGES: Message[] = [];

type ParticipantStatus = {
  userId: string;
  lastReadAt?: string | null;
  user: {
    id: string;
    name: string;
    avatar?: string | null;
    lastActiveAt?: string | Date | null;
  };
};

export function useChatData(
  conversationId: string,
  options: { muted?: boolean } = {},
) {
  const { data: session } = useSession();
  const {
    setMessages,
    addMessage,
    updateMessage,
    setTyping,
    isLoading,
    setIsLoading,
  } = useChatStore();

  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [pinnedMessages, setPinnedMessages] = useState<Message[]>([]);
  const [participantStatus, setParticipantStatus] = useState<
    ParticipantStatus[]
  >([]);
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(
    DEFAULT_CHAT_PREFERENCES.readReceipts,
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [filterSenderId, setFilterSenderId] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const isNearBottom = () => {
    const container = scrollContainerRef.current;
    if (!container) return true;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    return distanceFromBottom < 160;
  };

  const fetchMessages = async (reset = false, search = "") => {
    if (reset) setIsLoading(true);

    try {
      let url = `/api/chat/messages?conversationId=${conversationId}&_t=${Date.now()}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (filterStartDate) url += `&startDate=${filterStartDate}`;
      if (filterEndDate) url += `&endDate=${filterEndDate}`;
      if (filterSenderId) url += `&senderId=${filterSenderId}`;

      const res = await fetch(url);
      const data = await res.json();

      if (data.messages) {
        if (reset) {
          // Ensure sorted ASC
          const sorted = data.messages.sort(
            (a: Message, b: Message) =>
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
          );
          setMessages(conversationId, sorted);
        } else {
          setMessages(conversationId, data.messages);
        }
        setNextCursor(data.nextCursor);

        if (reset && !search) {
          setTimeout(() => {
            if (scrollRef.current) scrollRef.current.scrollIntoView();
          }, 100);
        }
      }
    } catch (err) {
      logger.error(err);
    } finally {
      if (reset) setIsLoading(false);
    }
  };

  const loadMore = async () => {
    if (!nextCursor || isFetchingMore) return;

    setIsFetchingMore(true);
    const oldHeight = scrollContainerRef.current?.scrollHeight || 0;

    try {
      const res = await fetch(
        `/api/chat/messages?conversationId=${conversationId}&cursor=${nextCursor}`,
      );
      const data = await res.json();

      if (data.messages && data.messages.length > 0) {
        // Prepend older messages without replacing the current cache.
        const current = useChatStore.getState().messages[conversationId] || [];
        setMessages(conversationId, [...data.messages, ...current]);
        setNextCursor(data.nextCursor);

        setTimeout(() => {
          if (scrollContainerRef.current) {
            const newHeight = scrollContainerRef.current.scrollHeight;
            scrollContainerRef.current.scrollTop = newHeight - oldHeight;
          }
        }, 0);
      } else {
        setNextCursor(undefined);
      }
    } catch (err) {
      logger.error(err);
    } finally {
      setIsFetchingMore(false);
    }
  };

  const fetchParticipants = async () => {
    try {
      const res = await fetch(
        `/api/chat/conversations/participants?conversationId=${conversationId}`,
      );
      const data = await res.json();
      if (Array.isArray(data)) {
        setParticipantStatus(data);
      }
    } catch (e) {
      logger.error(e);
    }
  };

  const fetchPinnedMessages = async () => {
    try {
      const res = await fetch(
        `/api/chat/messages/pinned?conversationId=${conversationId}`,
      );
      const data = await res.json();
      if (Array.isArray(data)) {
        setPinnedMessages(data);
      }
    } catch (e) {
      logger.error(e);
    }
  };

  const fetchPreferences = async () => {
    try {
      const res = await fetch("/api/chat/preferences", { cache: "no-store" });
      const data = await res.json();
      if (typeof data?.readReceipts === "boolean") {
        setReadReceiptsEnabled(data.readReceipts);
        return data.readReceipts;
      }
    } catch (e) {
      logger.error(e);
    }

    return DEFAULT_CHAT_PREFERENCES.readReceipts;
  };

  const markAsRead = async (broadcastReadReceipt = readReceiptsEnabled) => {
    try {
      await fetch("/api/chat/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, broadcastReadReceipt }),
      });
    } catch (e) {
      logger.error(e);
    }
  };

  // Initial Load & Realtime
  useEffect(() => {
    if (!conversationId) return;

    fetchMessages(true);
    fetchParticipants();
    fetchPinnedMessages();
    void (async () => {
      const shouldSendReadReceipts = await fetchPreferences();
      void markAsRead(shouldSendReadReceipts);
    })();

    const channel = supabaseClient
      .channel(`chat:${conversationId}`)
      .on("broadcast", { event: "new-message" }, (payload) => {
        // Broadcast is fast; database inserts are the reliable fallback.

        const newMessage = payload.payload;
        const formatted = {
          ...newMessage,
          createdAt: new Date(newMessage.createdAt).toISOString(),
          updatedAt: new Date(newMessage.updatedAt).toISOString(),
        };

        addMessage(conversationId, formatted);

        const shouldAutoScroll =
          formatted.senderId === session?.user?.id || isNearBottom();

        if (formatted.senderId !== session?.user?.id && !options.muted) {
          playChatSound("message");
        }

        if (formatted.senderId !== session?.user?.id && shouldAutoScroll) {
          void markAsRead(readReceiptsEnabled);
        }

        if (shouldAutoScroll) {
          setTimeout(() => {
            if (scrollRef.current) {
              scrollRef.current.scrollIntoView({ behavior: "smooth" });
            }
          }, 100);
        }
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "Message",
          filter: `conversationId=eq.${conversationId}`,
        },
        async (payload) => {
          // Database insert fallback.
          const newMessage = payload.new;
          const currentMessages =
            useChatStore.getState().messages[conversationId] || [];

          if (!currentMessages.some((m) => m.id === newMessage.id)) {
            try {
              const res = await fetch(
                `/api/chat/messages/single?id=${newMessage.id}`,
              );
              if (res.ok) {
                const fullMessage = await res.json();
                const shouldAutoScroll =
                  fullMessage.senderId === session?.user?.id || isNearBottom();
                addMessage(conversationId, fullMessage);

                if (
                  fullMessage.senderId !== session?.user?.id &&
                  !options.muted
                ) {
                  playChatSound("message");
                }

                if (
                  fullMessage.senderId !== session?.user?.id &&
                  shouldAutoScroll
                ) {
                  void markAsRead(readReceiptsEnabled);
                }

                if (shouldAutoScroll) {
                  setTimeout(() => {
                    if (scrollRef.current)
                      scrollRef.current.scrollIntoView({ behavior: "smooth" });
                  }, 100);
                }
              }
            } catch (e) {
              logger.error("Failed to fetch new message", e);
            }
          }
        },
      )
      .on("broadcast", { event: "message-updated" }, (payload) => {
        const { messageId, updates } = payload.payload;
        updateMessage(conversationId, messageId, updates);
      })
      .on("broadcast", { event: "message-deleted" }, (payload) => {
        const { messageId } = payload.payload;
        // Keep the deleted-message placeholder in the chat.
        updateMessage(conversationId, messageId, {
          deleted: true,
          content: null,
          attachments: [],
        });
      })
      .on("broadcast", { event: "reaction-updated" }, (payload) => {
        const { messageId, userId, emoji, action, reaction } = payload.payload;

        // We need to update the reactions array for this message
        const currentMessages =
          useChatStore.getState().messages[conversationId] || [];
        const message = currentMessages.find((m) => m.id === messageId);

        if (message) {
          let newReactions = [...(message.reactions || [])];

          if (action === "added" && reaction) {
            if (!newReactions.some((r) => r.id === reaction.id)) {
              newReactions.push(reaction);
            }
          } else if (action === "removed") {
            newReactions = newReactions.filter(
              (r) => !(r.userId === userId && r.emoji === emoji),
            );
          }

          updateMessage(conversationId, messageId, { reactions: newReactions });
        }
      })
      .on("broadcast", { event: "read-receipt" }, (payload) => {
        const { userId, lastReadAt } = payload.payload;
        setParticipantStatus((prev) =>
          prev.map((p) => (p.userId === userId ? { ...p, lastReadAt } : p)),
        );
      })
      .on("broadcast", { event: "typing" }, (payload) => {
        if (payload.payload.userId !== session?.user?.id) {
          setTyping(conversationId, payload.payload.name || "Someone", true);
          setTimeout(() => {
            setTyping(conversationId, payload.payload.name || "Someone", false);
          }, 3000);
        }
      })
      // Add other listeners (reactions, updates) as needed
      .subscribe();

    return () => {
      supabaseClient.removeChannel(channel);
    };
  }, [conversationId, options.muted, session?.user?.id]);

  useEffect(() => {
    const handlePreferencesUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<{ readReceipts?: boolean }>;
      if (typeof customEvent.detail?.readReceipts === "boolean") {
        setReadReceiptsEnabled(customEvent.detail.readReceipts);
      } else {
        void fetchPreferences();
      }
    };

    window.addEventListener(
      "chat-preferences-updated",
      handlePreferencesUpdated as EventListener,
    );
    return () => {
      window.removeEventListener(
        "chat-preferences-updated",
        handlePreferencesUpdated as EventListener,
      );
    };
  }, []);

  // Search Debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery) fetchMessages(true, searchQuery);
      else if (!isLoading) fetchMessages(true); // Reset if cleared
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  return {
    messages: useChatStore(
      (state) => state.messages[conversationId] || EMPTY_MESSAGES,
    ),
    isLoading,
    isFetchingMore,
    loadMore,
    fetchMessages, // exposed for manual refresh
    scrollRef,
    scrollContainerRef,
    pinnedMessages,
    participantStatus,
    readReceiptsEnabled,
    refreshPreferences: fetchPreferences,
    markAsRead,

    // Search & Filter State
    searchQuery,
    setSearchQuery,
    filterStartDate,
    setFilterStartDate,
    filterEndDate,
    setFilterEndDate,
    filterSenderId,
    setFilterSenderId,
  };
}
