"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { supabaseClient } from "@/lib/supabase-client";
import { initializeChatSounds, playChatSound } from "@/lib/chat-sounds";
import { logger } from "@/lib/logger";
import { useChatStore } from "@/stores/use-chat-store";

type ConversationSoundState = {
  muted?: boolean;
};

export function ChatMessageSoundListener() {
  const { data: session } = useSession();
  const conversationsRef = useRef<Map<string, ConversationSoundState>>(
    new Map(),
  );
  const playedMessageIdsRef = useRef<Set<string>>(new Set());

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/conversations?limit=100", {
        cache: "no-store",
      });
      if (!res.ok) return;

      const conversations = await res.json();
      if (!Array.isArray(conversations)) return;

      conversationsRef.current = new Map(
        conversations.map((conversation) => [
          conversation.id,
          { muted: Boolean(conversation.muted) },
        ]),
      );
    } catch (error) {
      logger.warn("Failed to refresh chat sound conversations:", error);
    }
  }, []);

  useEffect(() => {
    initializeChatSounds();
  }, []);

  useEffect(() => {
    if (!session?.user?.id) return;

    void refreshConversations();

    const channel = supabaseClient
      .channel(`chat-message-sounds:${session.user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "Message" },
        async (payload) => {
          const message = payload.new as {
            id?: string;
            conversationId?: string;
            senderId?: string;
          };

          if (!message.id || !message.conversationId) return;
          if (message.senderId === session.user.id) return;
          if (playedMessageIdsRef.current.has(message.id)) return;

          const activeConversationId =
            useChatStore.getState().activeConversationId;
          if (activeConversationId === message.conversationId) return;

          let conversation = conversationsRef.current.get(
            message.conversationId,
          );
          if (!conversation) {
            await refreshConversations();
            conversation = conversationsRef.current.get(message.conversationId);
          }

          if (!conversation || conversation.muted) return;

          playedMessageIdsRef.current.add(message.id);
          if (playedMessageIdsRef.current.size > 200) {
            const [oldestId] = playedMessageIdsRef.current;
            if (oldestId) playedMessageIdsRef.current.delete(oldestId);
          }

          playChatSound("message");
        },
      )
      .subscribe();

    return () => {
      supabaseClient.removeChannel(channel);
    };
  }, [refreshConversations, session?.user?.id]);

  return null;
}
