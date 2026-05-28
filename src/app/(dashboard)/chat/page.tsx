"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { ChatWindow } from "@/components/chat/chat-window";
import { ChatInfo } from "@/components/chat/chat-info";
import { NewChatDialog } from "@/components/chat/new-chat-dialog";
import {
  ChatSidebarSkeleton,
  ChatWindowSkeleton,
} from "@/components/chat/skeletons";
import { MessageSquare } from "lucide-react";
import { useChatPresence } from "@/hooks/use-chat-presence";
import { cn } from "@/lib/utils";
import { supabaseClient } from "@/lib/supabase-client";
import { useChatStore } from "@/stores/use-chat-store";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { logger } from "@/lib/logger";

export default function ChatPage({
  initialSearchOpen,
}: {
  initialSearchOpen?: boolean;
}) {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showChatInfo, setShowChatInfo] = useState(false);
  const isXL = useMediaQuery("(min-width: 1280px)");

  // Use store for typing users if needed, or fetch from hook
  const { typingUsers, setActiveConversationId } = useChatStore(); // Get typing users from store
  const onlineUsersHook = useChatPresence();

  useEffect(() => {
    setActiveConversationId(selectedId);
    return () => setActiveConversationId(null);
  }, [selectedId, setActiveConversationId]);

  useEffect(() => {
    const saved = localStorage.getItem("chat-info-open");
    if (saved !== null) {
      setShowChatInfo(JSON.parse(saved));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("chat-info-open", JSON.stringify(showChatInfo));
  }, [showChatInfo]);

  // Handle error parameters from URL
  useEffect(() => {
    const error = searchParams.get("error");
    if (error === "access_denied") {
      toast({
        title: t("chat.accessDenied"),
        description: t("chat.accessDeniedDescription"),
        variant: "destructive",
      });
      // Clean up the URL
      window.history.replaceState({}, "", "/chat");
    }
  }, [searchParams, toast]);

  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    if (initialSearchOpen !== undefined) setIsSearchOpen(initialSearchOpen);
  }, [initialSearchOpen]);
  const [isPinnedOpen, setIsPinnedOpen] = useState(false);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/conversations?limit=50");
      if (res.ok) {
        const data = await res.json();
        setConversations(data);
      }
    } catch (err) {
      logger.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();

    const channel = supabaseClient
      .channel("chat-list-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "Message" },
        async (payload) => {
          if (
            payload.eventType === "INSERT" ||
            payload.eventType === "UPDATE"
          ) {
            if (payload.new.senderId !== session?.user?.id) {
              await fetchConversations();
            }
          } else if (payload.eventType === "DELETE") {
            await fetchConversations();
          }
        },
      )
      .subscribe();

    const interval = setInterval(fetchConversations, 60000);
    return () => {
      clearInterval(interval);
      supabaseClient.removeChannel(channel);
    };
  }, [fetchConversations, session?.user?.id]);

  const handleConversationCreated = (conversation: any) => {
    if (!conversations.find((c) => c.id === conversation.id)) {
      setConversations((prev) => [conversation, ...prev]);
    }
    setSelectedId(conversation.id);
  };

  useEffect(() => {
    if (selectedId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedId ? { ...c, unreadCount: 0 } : c)),
      );
    }
  }, [selectedId]);

  const handleUpdateConversation = (id: string, updates: any) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    );
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleExitConversation = useCallback(() => {
    setShowChatInfo(false);
    setSelectedId(null);
    fetchConversations();
  }, [fetchConversations]);

  const selectedConversation = conversations.find((c) => c.id === selectedId);
  const partner = selectedConversation
    ? selectedConversation.participants.find(
        (p: any) => p.user.id !== session?.user?.id,
      )?.user
    : null;

  const handleMessageSent = (message: any) => {
    setConversations((prev) => {
      const index = prev.findIndex((c) => c.id === message.conversationId);
      if (index === -1) return prev;

      const updated = { ...prev[index] };
      updated.messages = [message];
      updated.lastMessageAt = message.createdAt;

      const newConversations = [...prev];
      newConversations.splice(index, 1);
      return [updated, ...newConversations];
    });
  };

  const handleMessageUpdated = (message: any) => {
    setConversations((prev) => {
      const index = prev.findIndex((c) => c.id === message.conversationId);
      if (index === -1) return prev;

      const updated = { ...prev[index] };
      if (
        updated.messages &&
        updated.messages[0] &&
        updated.messages[0].id === message.id
      ) {
        updated.messages = [message];
        updated.lastMessageAt = message.updatedAt || message.createdAt;

        const newConversations = [...prev];
        newConversations[index] = updated;
        return newConversations;
      }
      return prev;
    });
  };

  const handleMessageReplaced = (tempId: string, message: any) => {
    setConversations((prev) => {
      const index = prev.findIndex((c) => c.id === message.conversationId);
      if (index === -1) return prev;

      const updated = { ...prev[index] };
      if (
        updated.messages &&
        updated.messages[0] &&
        updated.messages[0].id === tempId
      ) {
        updated.messages = [message];
        updated.lastMessageAt = message.createdAt;

        const newConversations = [...prev];
        newConversations[index] = updated;
        return newConversations;
      }
      return prev;
    });
  };

  const handleMessageDeleted = (_messageId: string) => {
    fetchConversations();
  };

  return (
    <div className="flex h-[calc(100dvh-4.75rem)] min-w-0 overflow-hidden rounded-lg border bg-background shadow-sm sm:h-[calc(100dvh-6rem)] lg:h-[calc(100dvh-7rem)]">
      <div
        className={cn(
          "w-full min-w-0 flex-shrink-0 bg-background md:w-auto",
          selectedId ? "hidden md:flex" : "flex",
        )}
      >
        {isLoading ? (
          <ChatSidebarSkeleton />
        ) : (
          <ChatSidebar
            conversations={conversations}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onNewChat={() => setIsNewChatOpen(true)}
            onlineUsers={onlineUsersHook}
            onUpdateConversation={handleUpdateConversation}
            onDeleteConversation={handleDeleteConversation}
            typingUsers={typingUsers}
          />
        )}
      </div>

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          !selectedId ? "hidden md:flex" : "flex",
        )}
      >
        {selectedId && selectedConversation ? (
          <ChatWindow
            conversationId={selectedId}
            partnerName={
              selectedConversation.type === "GROUP"
                ? selectedConversation.name
                : partner?.name || t("chat.unknown")
            }
            partnerAvatar={partner?.avatar}
            partnerId={partner?.id}
            participants={selectedConversation.participants}
            muted={selectedConversation.muted}
            type={selectedConversation.type}
            createdAt={selectedConversation.createdAt}
            theme={selectedConversation.theme}
            emoji={selectedConversation.customEmoji}
            onBack={() => setSelectedId(null)}
            onToggleInfo={() => setShowChatInfo(!showChatInfo)}
            isInfoOpen={showChatInfo}
            isSearchOpen={isSearchOpen}
            onSearchClose={() => setIsSearchOpen(false)}
            isPinnedOpen={isPinnedOpen}
            onPinnedClose={() => setIsPinnedOpen(false)}
            onlineUsers={onlineUsersHook}
            onMessageSent={handleMessageSent}
            onMessageUpdated={handleMessageUpdated}
            onMessageDeleted={handleMessageDeleted}
            onMessageReplaced={handleMessageReplaced}
          />
        ) : isLoading ? (
          <ChatWindowSkeleton />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8">
            <div className="bg-muted/50 p-6 rounded-full mb-4">
              <MessageSquare className="h-12 w-12 text-muted-foreground/50" />
            </div>
            <h3 className="font-semibold text-lg mb-2">
              {t("chat.yourMessages")}
            </h3>
            <p className="text-sm max-w-sm text-center">
              {t("chat.emptyPageDescription")}
            </p>
            <button
              onClick={() => setIsNewChatOpen(true)}
              className="mt-6 px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium hover:bg-primary/90"
            >
              {t("chat.startNewChat")}
            </button>
          </div>
        )}
      </div>

      {selectedId && selectedConversation && showChatInfo && isXL && (
        <div className="hidden w-96 flex-col overflow-hidden border-l bg-background xl:flex">
          <ChatInfo
            conversationId={selectedId}
            participants={selectedConversation.participants}
            type={selectedConversation.type}
            name={
              selectedConversation.type === "GROUP"
                ? selectedConversation.name
                : partner?.name || t("chat.unknown")
            }
            createdAt={selectedConversation.createdAt}
            theme={selectedConversation.theme}
            emoji={selectedConversation.customEmoji}
            onUpdate={fetchConversations}
            className="h-full"
            onSearch={() => setIsSearchOpen(!isSearchOpen)}
            onViewPinned={() => setIsPinnedOpen(!isPinnedOpen)}
            onlineUsers={onlineUsersHook}
            onConversationExit={handleExitConversation}
          />
        </div>
      )}

      {/* Mobile/Tablet Info Sheet */}
      <Sheet
        open={!!(selectedId && selectedConversation && showChatInfo && !isXL)}
        onOpenChange={setShowChatInfo}
      >
        <SheetContent
          side="right"
          className="w-full border-l p-0 sm:w-[32rem] md:w-[36rem]"
        >
          <SheetTitle className="sr-only">{t("chat.details")}</SheetTitle>
          {selectedId && selectedConversation && (
            <ChatInfo
              conversationId={selectedId}
              participants={selectedConversation.participants}
              type={selectedConversation.type}
              name={
                selectedConversation.type === "GROUP"
                  ? selectedConversation.name
                  : partner?.name || t("chat.unknown")
              }
              createdAt={selectedConversation.createdAt}
              theme={selectedConversation.theme}
              emoji={selectedConversation.customEmoji}
              onUpdate={fetchConversations}
              className="h-full"
              onSearch={() => {
                setIsSearchOpen(!isSearchOpen);
                setShowChatInfo(false); // Close sheet on mobile when searching
              }}
              onViewPinned={() => {
                setIsPinnedOpen(!isPinnedOpen);
                setShowChatInfo(false);
              }}
              onlineUsers={onlineUsersHook}
              onConversationExit={handleExitConversation}
            />
          )}
        </SheetContent>
      </Sheet>

      <NewChatDialog
        open={isNewChatOpen}
        onOpenChange={setIsNewChatOpen}
        onConversationCreated={handleConversationCreated}
      />
    </div>
  );
}
