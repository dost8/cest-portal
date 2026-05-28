import { ArrowDown, Loader2 } from "lucide-react";
import { RefObject, useEffect, useState, memo } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/use-translation";

import { MessageItem } from "./message-item";
import { Message } from "./types";

// Memoized Message Item to prevent unnecessary re-renders
const MemoizedMessageItem = memo(MessageItem, (prev, next) => {
  return (
    prev.message.id === next.message.id &&
    prev.message.updatedAt === next.message.updatedAt &&
    prev.isLast === next.isLast &&
    prev.seenBy?.length === next.seenBy?.length
  );
});

interface MessageListProps {
  messages: Message[];
  isLoading: boolean;
  isFetchingMore: boolean;
  typingUsers: Set<string>;
  scrollRef: RefObject<HTMLDivElement>;
  scrollContainerRef: RefObject<HTMLDivElement>;
  onScroll: (e: React.UIEvent<HTMLDivElement>) => void;
  searchQuery: string;
  theme: string;
  isGroup: boolean;
  // Actions
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message, type: "everyone" | "for_me") => void;
  onRetry: (message: Message) => void;
  onForward: (message: Message) => void;
  onPin: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onViewReactions: (message: Message) => void;
  lastSeenMessages: Record<string, string[]>;
}

export function MessageList({
  messages,
  isLoading,
  isFetchingMore,
  typingUsers,
  scrollRef,
  scrollContainerRef,
  onScroll,
  searchQuery,
  theme,
  isGroup,
  onReply,
  onEdit,
  onDelete,
  onRetry,
  onForward,
  onPin,
  onReact,
  onViewReactions,
  lastSeenMessages,
}: MessageListProps) {
  const { data: session } = useSession();
  const { t } = useTranslation();
  const currentUserId = session?.user?.id;
  const [showScrollButton, setShowScrollButton] = useState(false);

  // Check scroll position
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    onScroll(e);
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    // Show button if we are more than 300px away from bottom
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 300;
    setShowScrollButton(!isNearBottom);
  };

  const scrollToBottom = () => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="relative flex-1 overflow-hidden flex flex-col">
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 scroll-smooth"
        onScroll={handleScroll}
      >
        {isLoading && !isFetchingMore ? (
          <div className="flex justify-center p-4">
            <Loader2 className="animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center text-muted-foreground mt-10">
            {searchQuery
              ? t("chat.noMessagesFound")
              : t("chat.noMessagesSayHi")}
          </div>
        ) : (
          <>
            {isFetchingMore && (
              <div className="flex justify-center p-2">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            )}

            {messages.map((msg, index) => {
              const isMe = msg.senderId === currentUserId;
              const isLast = index === messages.length - 1;
              const seenBy = lastSeenMessages[msg.id];

              return (
                <MemoizedMessageItem
                  key={msg.id}
                  message={msg}
                  isMe={isMe}
                  isLast={isLast}
                  isGroup={isGroup}
                  theme={theme}
                  onReply={onReply}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onRetry={onRetry}
                  onForward={onForward}
                  onPin={onPin}
                  onReact={onReact}
                  onViewReactions={onViewReactions}
                  seenBy={seenBy}
                />
              );
            })}
          </>
        )}

        {/* Typing Indicator */}
        {typingUsers.size > 0 && (
          <div className="text-xs text-muted-foreground italic ml-4 animate-pulse">
            {t("chat.usersTyping", {
              names: Array.from(typingUsers).join(", "),
            })}
          </div>
        )}

        <div ref={scrollRef} />
      </div>

      {showScrollButton && (
        <Button
          size="icon"
          variant="secondary"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full shadow-md z-10 animate-in fade-in zoom-in duration-200"
          onClick={scrollToBottom}
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
