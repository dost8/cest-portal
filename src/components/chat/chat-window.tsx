"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useChatStore } from "@/stores/use-chat-store";
import { useChatData } from "@/hooks/use-chat-data";
import { useToast } from "@/hooks/use-toast";
import { ChatHeader } from "./chat-header";
import { MessageList } from "./message-list";
import { ChatInput } from "./chat-input";
import { ForwardMessageDialog } from "./forward-message-dialog";
import { MessageReactionsDialog } from "./message-reactions-dialog";
import { Message } from "./types";
import { Pin } from "lucide-react";
import { format } from "date-fns";
import { logger } from "@/lib/logger";
import { playChatSound } from "@/lib/chat-sounds";
import { useTranslation } from "@/hooks/use-translation";

const AI_MENTION_REGEX =
  /(^|[\s*_~`])@(ai|cestbot|cest\s+ai|cest-ai)(?=\s|[,.!?;:*\)]|$)/i;
const AI_REFRESH_DELAYS_MS = [1500, 3500, 7000, 12000, 20000];

interface ChatParticipant {
  user: {
    id: string;
    name: string;
    avatar?: string | null;
    email?: string;
    lastActiveAt?: string | Date | null;
  };
  joinedAt?: string;
  lastReadAt?: string | null;
  nickname?: string | null;
  muted?: boolean;
  archived?: boolean;
  deleted?: boolean;
}

interface ChatWindowProps {
  conversationId: string;
  partnerName: string; // Or group name
  partnerAvatar?: string;
  partnerId?: string;
  participants?: ChatParticipant[];
  muted?: boolean;
  type?: "DIRECT" | "GROUP";
  createdAt?: string;
  onBack?: () => void;
  onToggleInfo?: () => void;
  isInfoOpen?: boolean;
  isSearchOpen?: boolean;
  onSearchClose?: () => void;
  isPinnedOpen?: boolean;
  onPinnedClose?: () => void;
  onlineUsers?: Set<string>;
  theme?: string;
  emoji?: string;
  onMessageSent?: (message: Message) => void;
  onMessageUpdated?: (message: Message) => void;
  onMessageDeleted?: (messageId: string) => void;
  onMessageReplaced?: (tempId: string, message: Message) => void;
}

export function ChatWindow({
  conversationId,
  partnerName,
  partnerAvatar,
  partnerId,
  participants,
  muted = false,
  type = "DIRECT",
  onBack,
  onToggleInfo,
  isInfoOpen,
  isSearchOpen: initialSearchOpen,
  onSearchClose,
  isPinnedOpen,
  onlineUsers,
  theme = "blue",
  onMessageSent,
  onMessageUpdated,
  onMessageDeleted,
  onMessageReplaced,
}: ChatWindowProps) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const { t } = useTranslation();

  // Store
  const {
    replyTo,
    setReplyTo,
    editingMessage,
    setEditingMessage,
    isSending,
    setIsSending,
    updateMessage,
    removeMessage,
    addMessage,
    replaceTempMessage,
    typingUsers,
  } = useChatStore();

  // Data Hook
  const {
    messages,
    isLoading,
    isFetchingMore,
    loadMore,
    scrollRef,
    scrollContainerRef,
    pinnedMessages,
    participantStatus,
    readReceiptsEnabled,
    searchQuery,
    setSearchQuery,
    filterStartDate,
    setFilterStartDate,
    filterEndDate,
    setFilterEndDate,
    filterSenderId,
    setFilterSenderId,
    fetchMessages,
  } = useChatData(conversationId, { muted });

  // Local UI State
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(
    null,
  );
  const [viewingReactions, setViewingReactions] = useState<Message | null>(
    null,
  );
  const [isSearchOpen, setIsSearchOpen] = useState(initialSearchOpen || false);
  const aiRefreshTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const aiFallbackSoundPlayedRef = useRef(false);

  const clearAiRefreshTimers = () => {
    aiRefreshTimersRef.current.forEach((timer) => clearTimeout(timer));
    aiRefreshTimersRef.current = [];
  };

  const scheduleAiMentionRefresh = () => {
    clearAiRefreshTimers();
    aiFallbackSoundPlayedRef.current = false;

    aiRefreshTimersRef.current = AI_REFRESH_DELAYS_MS.map((delay) =>
      setTimeout(() => {
        const previousMessages =
          useChatStore.getState().messages[conversationId] || [];
        const previousMessageIds = new Set(
          previousMessages.map((message) => message.id),
        );

        void fetchMessages(false).then(() => {
          const nextMessages =
            useChatStore.getState().messages[conversationId] || [];
          const hasNewAssistantReply = nextMessages.some(
            (message) =>
              !previousMessageIds.has(message.id) &&
              message.senderId !== session?.user?.id &&
              message.sender?.name?.toLowerCase().includes("cest ai"),
          );

          if (hasNewAssistantReply && !aiFallbackSoundPlayedRef.current) {
            aiFallbackSoundPlayedRef.current = true;
            playChatSound("message");
            clearAiRefreshTimers();
          }

          setTimeout(() => {
            scrollRef.current?.scrollIntoView({ behavior: "smooth" });
          }, 100);
        });
      }, delay),
    );
  };

  // Sync initialSearchOpen prop
  useEffect(() => {
    if (initialSearchOpen !== undefined) setIsSearchOpen(initialSearchOpen);
  }, [initialSearchOpen]);

  useEffect(() => clearAiRefreshTimers, [conversationId]);

  // Force scroll to bottom when conversationId changes (open new chat)
  useEffect(() => {
    setTimeout(() => {
      if (scrollRef.current) scrollRef.current.scrollIntoView();
    }, 100);
  }, [conversationId, scrollRef]);

  // Handle Scroll (Infinite Loading)
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop } = e.currentTarget;
    if (scrollTop === 0 && !isFetchingMore && !searchQuery) {
      loadMore();
    }
  };

  // Actions
  const handleSend = async (
    content: string,
    files: File[],
    audioBlob: Blob | null,
  ) => {
    setIsSending(true);
    const tempId = `temp-${Date.now()}`;
    const normalizedContent = content.trim();
    const shouldRefreshForAiMention = AI_MENTION_REGEX.test(normalizedContent);

    if (editingMessage) {
      const previousMessage = editingMessage;
      const optimisticUpdatedMessage = {
        ...editingMessage,
        content: normalizedContent,
        updatedAt: new Date().toISOString(),
      };

      updateMessage(conversationId, editingMessage.id, {
        content: normalizedContent,
        updatedAt: optimisticUpdatedMessage.updatedAt,
      });
      setEditingMessage(null);
      onMessageUpdated?.(optimisticUpdatedMessage);

      try {
        const res = await fetch("/api/chat/messages/manage", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageId: editingMessage.id,
            content: normalizedContent,
          }),
        });

        if (!res.ok) {
          throw new Error("Failed to update message");
        }

        const updatedMessage = await res.json();
        updateMessage(conversationId, editingMessage.id, updatedMessage);
        onMessageUpdated?.(updatedMessage);
      } catch (err) {
        logger.error(err);
        updateMessage(conversationId, previousMessage.id, {
          content: previousMessage.content,
          updatedAt: previousMessage.updatedAt,
        });
        onMessageUpdated?.(previousMessage);
        setEditingMessage(previousMessage);
        toast({
          title: t("common.unexpectedError"),
          description: t("chat.updateMessageFailed"),
          variant: "destructive",
        });
      } finally {
        setIsSending(false);
      }

      return;
    }

    // Prepare temporary attachments for optimistic UI
    const tempAttachments: Message["attachments"] = [];

    if (files.length > 0) {
      files.forEach((file, index) => {
        tempAttachments.push({
          id: `temp-att-${Date.now()}-${index}`,
          fileUrl: URL.createObjectURL(file), // Local preview URL
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
        });
      });
    }

    if (audioBlob) {
      tempAttachments.push({
        id: `temp-audio-${Date.now()}`,
        fileUrl: URL.createObjectURL(audioBlob),
        fileName: t("chat.voiceMessage"),
        fileType: "audio/webm",
        fileSize: audioBlob.size,
      });
    }

    // Create Temp Message immediately
    const tempMessage: Message = {
      id: tempId,
      conversationId,
      senderId: session?.user?.id || "",
      content: normalizedContent,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sender: {
        id: session?.user?.id || "",
        name: session?.user?.name || t("chat.me"),
        avatar: session?.user?.avatar || undefined,
      },
      attachments: tempAttachments,
      reactions: [],
      replyTo: replyTo
        ? {
            id: replyTo.id,
            content: replyTo.content,
            sender: { name: replyTo.sender.name },
          }
        : undefined,
      status: "sending",
    };

    // 1. Optimistic Update (Store + Sidebar)
    addMessage(conversationId, tempMessage);
    setReplyTo(null);
    onMessageSent?.(tempMessage);

    // Scroll to bottom
    setTimeout(
      () => scrollRef.current?.scrollIntoView({ behavior: "smooth" }),
      100,
    );

    try {
      const uploadedAttachments = [];

      // 2. Upload Files
      if (files.length > 0) {
        for (const file of files) {
          const formData = new FormData();
          formData.append("file", file);
          const uploadRes = await fetch("/api/chat/upload", {
            method: "POST",
            body: formData,
          });
          if (!uploadRes.ok) {
            throw new Error("Failed to upload file");
          }
          const data = await uploadRes.json();
          uploadedAttachments.push({
            fileUrl: data.url,
            fileName: data.fileName,
            fileType: data.fileType,
            fileSize: data.fileSize,
          });
        }
      }

      // Upload Audio
      if (audioBlob) {
        const audioFile = new File([audioBlob], "voice-message.webm", {
          type: "audio/webm",
        });
        const formData = new FormData();
        formData.append("file", audioFile);
        const uploadRes = await fetch("/api/chat/upload", {
          method: "POST",
          body: formData,
        });
        if (!uploadRes.ok) {
          throw new Error("Failed to upload voice message");
        }
        const data = await uploadRes.json();
        uploadedAttachments.push({
          fileUrl: data.url,
          fileName: t("chat.voiceMessage"),
          fileType: "audio/webm",
          fileSize: data.fileSize,
        });
      }

      // 3. Send Message to API
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          content: normalizedContent,
          attachments: uploadedAttachments,
          replyToId: replyTo?.id,
        }),
      });

      if (res.ok) {
        const newMessage = await res.json();
        // 4. Update Store with Real Message (replace temp)
        replaceTempMessage(conversationId, tempId, {
          ...newMessage,
          status: "sent",
          attachments: newMessage.attachments,
        });

        // Notify parent to update sidebar snippet (replace temp with real)
        onMessageReplaced?.(tempId, {
          ...newMessage,
          status: "sent",
          attachments: newMessage.attachments,
        });

        if (shouldRefreshForAiMention) {
          scheduleAiMentionRefresh();
        }
      } else {
        throw new Error("Failed to send");
      }
    } catch (err) {
      logger.error(err);
      const errorMsg = { ...tempMessage, status: "error" as const };
      updateMessage(conversationId, tempId, { status: "error" });
      onMessageUpdated?.(errorMsg);
      toast({
        title: t("common.unexpectedError"),
        description: t("chat.sendMessageFailed"),
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleRetry = async (message: Message) => {
    // Remove failed message
    removeMessage(conversationId, message.id);

    // Retry sending content
    if (message.attachments && message.attachments.length > 0) {
      toast({
        title: t("chat.retryWarning"),
        description: t("chat.retryWarningDescription"),
        variant: "destructive",
      });
    }

    if (message.content) {
      handleSend(message.content, [], null);
    }
  };

  const handleDelete = async (
    message: Message,
    type: "everyone" | "for_me",
  ) => {
    // Optimistic
    if (type === "everyone") {
      updateMessage(conversationId, message.id, {
        deleted: true,
        content: null,
        attachments: [],
      });
      // Sidebar Update
      onMessageUpdated?.({
        ...message,
        deleted: true,
        content: null,
        attachments: [],
      });
    } else {
      removeMessage(conversationId, message.id);
      // Sidebar Update - if it was the last message, we might need to fetch the previous one or just remove it from snippet
      onMessageDeleted?.(message.id);
    }

    try {
      await fetch(
        `/api/chat/messages/manage?messageId=${message.id}&type=${type}`,
        { method: "DELETE" },
      );
    } catch (e) {
      logger.error(e);
    }
  };

  const handlePin = async (message: Message) => {
    const newIsPinned = !message.isPinned;
    updateMessage(conversationId, message.id, { isPinned: newIsPinned });

    try {
      await fetch("/api/chat/messages/manage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: message.id, isPinned: newIsPinned }),
      });
    } catch (e) {
      logger.error(e);
    }
  };

  const handleReact = async (message: Message, emoji: string) => {
    // Optimistic Update
    const currentReactions = message.reactions || [];
    const existingReaction = currentReactions.find(
      (r) => r.userId === session?.user?.id && r.emoji === emoji,
    );

    let newReactions;
    if (existingReaction) {
      // Remove
      newReactions = currentReactions.filter(
        (r) => r.id !== existingReaction.id,
      );
    } else {
      // Add
      const tempReaction = {
        id: `temp-${Date.now()}`,
        messageId: message.id,
        userId: session?.user?.id || "",
        emoji,
        createdAt: new Date().toISOString(),
        user: {
          id: session?.user?.id || "",
          name: session?.user?.name || t("chat.me"),
          avatar: session?.user?.avatar || null,
        },
      };
      newReactions = [...currentReactions, tempReaction];
    }

    updateMessage(conversationId, message.id, { reactions: newReactions });

    try {
      const res = await fetch("/api/chat/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: message.id, emoji }),
      });

      if (!res.ok) {
        // Revert on failure
        updateMessage(conversationId, message.id, {
          reactions: currentReactions,
        });
      }
    } catch (e) {
      logger.error(e);
      updateMessage(conversationId, message.id, {
        reactions: currentReactions,
      });
    }
  };

  const handleForward = async (targetIds: string[]) => {
    if (!forwardingMessage) return;
    const msg = forwardingMessage;
    setForwardingMessage(null);

    // Batch send
    await Promise.all(
      targetIds.map(async (tid) => {
        try {
          await fetch("/api/chat/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              conversationId: tid,
              content: msg.content,
              attachments: msg.attachments,
            }),
          });
        } catch (e) {
          logger.error(e);
        }
      }),
    );

    toast({
      title: t("chat.forwarded"),
      description: t("chat.forwardedDescription"),
    });
  };

  const handleStartCall = (callType: "video" | "audio") => {
    // Use Jitsi for both direct and group calls for consistency and reliability
    // If direct, we can still use the helper in context which now uses Jitsi
    if (type === "DIRECT" && partnerId) {
      // startCall(partnerId, conversationId, partnerName, partnerAvatar, callType);
      // Don't use startCall from context as it sends a message without optimistic update.
      // Instead, use handleSend directly for consistent behavior.
      const roomName = `cest-portal-${conversationId}-${Date.now().toString().slice(-6)}`;
      const meetUrl = `/meet/${roomName}?audioOnly=${callType === "audio"}&conversationId=${conversationId}`;

      // Use branded text for better UX
      const callText =
        callType === "audio" ? "CEST Audio Call" : "CEST Video Chat";

      handleSend(`Started a ${callText}. Join here: ${meetUrl}`, [], null);
      window.open(`${meetUrl}&initiator=true`, "_blank");
    } else if (type === "GROUP") {
      // Manually handle group call logic or use the same startCall with a generic ID
      const roomName = `cest-portal-${conversationId}-${Date.now().toString().slice(-6)}`;
      const meetUrl = `/meet/${roomName}?audioOnly=${callType === "audio"}&conversationId=${conversationId}`;

      const callText =
        callType === "audio" ? "CEST Audio Call" : "CEST Video Chat";

      handleSend(`Started a ${callText}. Join here: ${meetUrl}`, [], null);
      window.open(`${meetUrl}&initiator=true`, "_blank");
    } else {
      // Fallback if no partner ID (shouldn't happen in direct)
      const roomName = `cest-portal-${conversationId}-${Date.now().toString().slice(-6)}`;
      const meetUrl = `/meet/${roomName}?audioOnly=${callType === "audio"}&conversationId=${conversationId}`;
      handleSend(`Started a call. Join here: ${meetUrl}`, [], null);
      window.open(`${meetUrl}&initiator=true`, "_blank");
    }
  };

  // Last Seen Logic
  const lastSeenMessages: Record<string, string[]> = {};
  if (participantStatus && messages.length > 0) {
    participantStatus.forEach((p) => {
      if (p.user.id === session?.user?.id) return;
      if (!p.lastReadAt) return;

      const readTime = new Date(p.lastReadAt).getTime();
      // Messages are sorted desc (newest first)
      const lastReadMsg = messages.find(
        (m) => new Date(m.createdAt).getTime() <= readTime,
      );

      if (lastReadMsg) {
        if (!lastSeenMessages[lastReadMsg.id]) {
          lastSeenMessages[lastReadMsg.id] = [];
        }
        lastSeenMessages[lastReadMsg.id].push(p.user.name.split(" ")[0]);
      }
    });
  }

  // Find partner's last active time (for Direct chat)
  const partnerStatus =
    type === "DIRECT"
      ? participantStatus?.find((p) => p.user.id !== session?.user?.id)
      : null;

  const hasRecentPresence = partnerStatus?.user?.lastActiveAt
    ? new Date(partnerStatus.user.lastActiveAt).getTime() > Date.now() - 120000
    : false;

  const isPartnerOnline = partnerId
    ? Boolean(onlineUsers?.has(partnerId) || hasRecentPresence)
    : false;

  return (
    <div className="flex flex-col h-full bg-background relative">
      <ChatHeader
        partnerName={partnerName}
        partnerAvatar={partnerAvatar}
        partnerId={partnerId}
        isOnline={isPartnerOnline}
        lastActiveAt={partnerStatus?.user?.lastActiveAt || undefined} // We need to ensure participantStatus includes user.lastActiveAt
        type={type}
        onBack={onBack}
        onCall={handleStartCall}
        isSearchOpen={isSearchOpen}
        searchQuery={searchQuery}
        onSearchOpen={() => setIsSearchOpen(true)}
        onSearchClose={() => {
          setIsSearchOpen(false);
          onSearchClose?.();
        }}
        onSearchChange={setSearchQuery}
        filterSenderId={filterSenderId}
        filterStartDate={filterStartDate}
        filterEndDate={filterEndDate}
        participants={participants}
        onFilterChange={(f) => {
          if (f.senderId !== undefined) setFilterSenderId(f.senderId);
          if (f.startDate !== undefined) setFilterStartDate(f.startDate);
          if (f.endDate !== undefined) setFilterEndDate(f.endDate);
        }}
        onFilterApply={() => fetchMessages(true, searchQuery)}
        onFilterClear={() => {
          setFilterSenderId("");
          setFilterStartDate("");
          setFilterEndDate("");
          fetchMessages(true);
        }}
        onToggleInfo={onToggleInfo}
        isInfoOpen={isInfoOpen}
      />

      {/* Pinned Messages Panel */}
      {isPinnedOpen && (
        <div className="bg-muted/30 border-b p-2 animate-in slide-in-from-top-2">
          <div className="flex items-center justify-between mb-2 px-2">
            <h4 className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
              <Pin className="h-3 w-3" /> {t("chat.pinnedMessages")}
            </h4>
          </div>
          <div className="max-h-32 overflow-y-auto space-y-2 px-2">
            {pinnedMessages.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">
                {t("chat.noPinnedMessages")}
              </p>
            ) : (
              pinnedMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="text-xs bg-background p-2 rounded border cursor-pointer hover:bg-accent/50"
                >
                  <div className="font-semibold flex justify-between">
                    {msg.sender.name}
                    <span className="text-[10px] text-muted-foreground">
                      {format(new Date(msg.createdAt), "MM/dd p")}
                    </span>
                  </div>
                  <p className="truncate">
                    {msg.content || t("chat.attachment")}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <MessageList
        messages={messages}
        isLoading={isLoading}
        isFetchingMore={isFetchingMore}
        typingUsers={typingUsers[conversationId] || new Set()}
        scrollRef={scrollRef}
        scrollContainerRef={scrollContainerRef}
        onScroll={handleScroll}
        searchQuery={searchQuery}
        theme={theme}
        isGroup={type === "GROUP"}
        onReply={setReplyTo}
        onEdit={setEditingMessage}
        onDelete={handleDelete}
        onRetry={handleRetry}
        onForward={setForwardingMessage}
        onPin={handlePin}
        onReact={handleReact}
        onViewReactions={setViewingReactions}
        lastSeenMessages={lastSeenMessages}
      />

      <ChatInput
        onSend={handleSend}
        isSending={isSending}
        replyTo={replyTo}
        editingMessage={editingMessage}
        onCancelContext={() => {
          setReplyTo(null);
          setEditingMessage(null);
        }}
        conversationId={conversationId}
        readReceiptsEnabled={readReceiptsEnabled}
      />

      {/* Dialogs */}
      <ForwardMessageDialog
        open={!!forwardingMessage}
        onOpenChange={(open) => !open && setForwardingMessage(null)}
        onForward={handleForward}
        messageContent={forwardingMessage?.content}
        attachmentCount={forwardingMessage?.attachments?.length}
      />

      {viewingReactions && (
        <MessageReactionsDialog
          open={!!viewingReactions}
          onOpenChange={(open) => !open && setViewingReactions(null)}
          reactions={viewingReactions.reactions}
          onRemoveReaction={(emoji) => handleReact(viewingReactions, emoji)}
        />
      )}
    </div>
  );
}
