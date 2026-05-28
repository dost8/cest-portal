import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { supabaseClient } from "@/lib/supabase-client";
import { logger } from "@/lib/logger";

export function useUnreadChatCount() {
  const { data: session } = useSession();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      const res = await fetch("/api/chat/unread-count");
      if (res.ok) {
        const data = await res.json();
        setUnreadCount(data.count);
      }
    } catch (err) {
      logger.error("Error fetching unread count:", err);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id) return;

    const loadUnreadCount = async () => {
      try {
        const res = await fetch("/api/chat/unread-count");
        if (res.ok) {
          const data = await res.json();
          setUnreadCount(data.count);
        }
      } catch (err) {
        logger.error("Error fetching unread count:", err);
      }
    };

    void loadUnreadCount();

    const channel = supabaseClient
      .channel("navbar-unread-count")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "Message",
        },
        async (payload) => {
          // Ignore messages sent by the current user.
          if (payload.eventType === "INSERT") {
            if (payload.new.senderId !== session.user.id) {
              fetchUnreadCount();
            }
          } else if (
            payload.eventType === "UPDATE" ||
            payload.eventType === "DELETE"
          ) {
            fetchUnreadCount();
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "ConversationParticipant",
          filter: `userId=eq.${session.user.id}`,
        },
        () => {
          fetchUnreadCount();
        },
      )
      .subscribe();

    const interval = setInterval(fetchUnreadCount, 60000);

    return () => {
      supabaseClient.removeChannel(channel);
      clearInterval(interval);
    };
  }, [session?.user?.id, fetchUnreadCount]);

  return unreadCount;
}
