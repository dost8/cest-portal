import { useEffect, useState } from "react";
import { supabaseClient } from "@/lib/supabase-client";
import { useSession } from "next-auth/react";
import { logger } from "@/lib/logger";

export function useChatPresence() {
  const { data: session } = useSession();
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!session?.user?.id) return;

    const channel = supabaseClient.channel("global_presence_v3", {
      config: {
        presence: {
          key: session.user.id,
        },
      },
    });

    const updatePresence = () => {
      const newState = channel.presenceState();
      const userIds = new Set<string>();

      for (const key in newState) {
        if (key) userIds.add(key);

        const presences = newState[key] as any[];
        for (const presence of presences) {
          if (presence.user_id) {
            userIds.add(presence.user_id);
          }
        }
      }

      // Keep the current user visible immediately after connect.
      if (session?.user?.id) {
        userIds.add(session.user.id);
      }

      setOnlineUsers(userIds);
    };

    channel
      .on("presence", { event: "sync" }, updatePresence)
      .on("presence", { event: "join" }, updatePresence)
      .on("presence", { event: "leave" }, updatePresence)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            online_at: new Date().toISOString(),
            user_id: session.user.id,
          });
          updatePresence();
        }
      });

    // Keep lastActiveAt fresh while the tab is visible.
    const heartbeatInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetch("/api/chat/presence", { method: "POST" }).catch(logger.error);
      }
    }, 60000);

    fetch("/api/chat/presence", { method: "POST" }).catch(logger.error);

    return () => {
      supabaseClient.removeChannel(channel);
      clearInterval(heartbeatInterval);
    };
  }, [session?.user?.id]);

  return onlineUsers;
}
