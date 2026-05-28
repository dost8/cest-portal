"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useSession } from "next-auth/react";
import {
  Plus,
  Archive,
  Trash2,
  BellOff,
  Bell,
  MoreHorizontal,
  Mail,
  Phone,
  Video,
  LogOut,
  Clock,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/hooks/use-translation";

interface Conversation {
  id: string;
  participants: any[];
  messages: any[];
  lastMessageAt: string;
  type: "DIRECT" | "GROUP";
  name?: string;
  unreadCount?: number;
  muted?: boolean;
  archived?: boolean;
}

interface ChatSidebarProps {
  conversations: Conversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onlineUsers?: Set<string>;
  onUpdateConversation?: (id: string, updates: Partial<Conversation>) => void;
  onDeleteConversation?: (id: string) => void;
  typingUsers?: Record<string, Set<string>>;
}

const formatTimeAgo = (date: Date) => {
  const distance = formatDistanceToNow(date, { addSuffix: false });
  return distance
    .replace("less than a minute", "Just now")
    .replace("about ", "")
    .replace(" hours", "h")
    .replace(" hour", "h")
    .replace(" minutes", "m")
    .replace(" minute", "m")
    .replace(" days", "d")
    .replace(" day", "d")
    .replace(" months", "mo")
    .replace(" month", "mo")
    .replace(" years", "y")
    .replace(" year", "y");
};

const formatMessagePreview = (text?: string | null) => {
  if (!text) return "";

  return text
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/[*_`~>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { useCall } from "./call-context";
import { logger } from "@/lib/logger";

export function ChatSidebar({
  conversations,
  selectedId,
  onSelect,
  onNewChat,
  onlineUsers,
  onUpdateConversation,
  onDeleteConversation,
  typingUsers,
}: ChatSidebarProps) {
  const { data: session } = useSession();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState("all");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [conversationToDelete, setConversationToDelete] = useState<
    string | null
  >(null);
  const { startCall } = useCall();

  const getPartner = (conversation: Conversation) => {
    if (conversation.type === "GROUP")
      return {
        name: conversation.name || t("chat.groupChat"),
        avatar: null,
        id: null,
      };
    const partner = conversation.participants?.find(
      (p) => p.user.id !== session?.user?.id,
    )?.user;
    return partner || { name: t("chat.unknown"), avatar: null, id: null };
  };

  const filteredConversations = conversations.filter((conv) => {
    // Filter logic
    if (activeTab === "archived") return conv.archived;

    // Hide archived from other tabs
    if (conv.archived) return false;

    if (activeTab === "unread") return (conv.unreadCount || 0) > 0;
    if (activeTab === "groups") return conv.type === "GROUP";
    return true;
  });

  const handleAction = async (
    e: React.MouseEvent,
    action: string,
    conversationId: string,
  ) => {
    e.stopPropagation();

    const conversation = conversations.find((c) => c.id === conversationId);
    if (!conversation) return;

    if (action === "delete") {
      setConversationToDelete(conversationId);
      setDeleteConfirmOpen(true);
      return;
    }

    if (action === "audio_call" || action === "video_call") {
      const partner = getPartner(conversation);
      if (partner.id) {
        startCall(
          partner.id,
          conversation.id,
          partner.name,
          partner.avatar,
          action === "audio_call" ? "audio" : "video",
        );
      }
      return;
    }

    // Optimistic update
    let updates: Partial<Conversation> = {};
    if (action === "mark_unread")
      updates = { unreadCount: Math.max(1, conversation.unreadCount || 0) };
    if (action === "mute") updates = { muted: true };
    if (action === "unmute") updates = { muted: false };
    if (action === "archive") updates = { archived: true };
    if (action === "unarchive") updates = { archived: false };
    if (action === "leave" && onDeleteConversation) {
      onDeleteConversation(conversationId);
    }

    if (Object.keys(updates).length > 0 && onUpdateConversation) {
      onUpdateConversation(conversationId, updates);
    }

    try {
      // Persist the conversation action.
      await fetch(`/api/chat/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
    } catch (err) {
      logger.error(err);
    }
  };

  const confirmDelete = async () => {
    if (!conversationToDelete) return;

    // Optimistic delete
    if (onDeleteConversation) {
      onDeleteConversation(conversationToDelete);
    }
    setDeleteConfirmOpen(false);

    try {
      await fetch(`/api/chat/conversations/${conversationToDelete}`, {
        method: "DELETE",
      });
      // Ideally trigger a refresh or callback
    } catch (err) {
      logger.error(err);
    } finally {
      setConversationToDelete(null);
    }
  };

  return (
    <div className="flex h-full w-full min-w-0 flex-col border-r bg-background md:w-96">
      <div className="space-y-3 border-b p-3 sm:p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-lg">{t("chat.chats")}</h2>
          <Button
            size="icon"
            variant="ghost"
            onClick={onNewChat}
            className="h-9 w-9"
          >
            <Plus className="h-5 w-5" />
          </Button>
        </div>

        <Tabs
          defaultValue="all"
          value={activeTab}
          onValueChange={setActiveTab}
          className="w-full"
        >
          <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto bg-transparent p-0">
            <TabsTrigger
              value="all"
              className="h-9 rounded-full border border-transparent bg-muted px-4 text-xs data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("common.all")}
            </TabsTrigger>
            <TabsTrigger
              value="unread"
              className="h-9 rounded-full border border-transparent bg-muted px-4 text-xs data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("chat.unread")}
            </TabsTrigger>
            <TabsTrigger
              value="groups"
              className="h-9 rounded-full border border-transparent bg-muted px-4 text-xs data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("chat.groups")}
            </TabsTrigger>
            <TabsTrigger
              value="archived"
              className="h-9 rounded-full border border-transparent bg-muted px-4 text-xs data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {t("chat.archived")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-1 p-2">
          {filteredConversations.length === 0 ? (
            <div className="text-center text-muted-foreground p-4 text-sm">
              {t("chat.noConversations")}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const partner = getPartner(conv);
              const lastMessage = conv.messages?.[0];
              const isSelected = selectedId === conv.id;
              const isOnline =
                partner.id &&
                (onlineUsers?.has(partner.id) ||
                  (partner.lastActiveAt &&
                    new Date(partner.lastActiveAt).getTime() >
                      Date.now() - 120000));
              const isUnread = (conv.unreadCount || 0) > 0;
              const messagePreview = formatMessagePreview(lastMessage?.content);

              // Typing status
              const isTyping = typingUsers?.[conv.id]?.size
                ? typingUsers[conv.id].size > 0
                : false;

              return (
                <div
                  key={conv.id}
                  onClick={() => onSelect(conv.id)}
                  className={cn(
                    "group relative flex min-w-0 cursor-pointer items-start gap-3 rounded-lg p-3 text-left transition-colors",
                    isSelected ? "bg-accent" : "hover:bg-accent/50",
                  )}
                >
                  <div className="relative">
                    <Avatar>
                      <AvatarImage src={partner.avatar || ""} />
                      <AvatarFallback>
                        {partner.name?.[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div
                      className={cn(
                        "absolute bottom-0 right-0 w-3 h-3 border-2 border-background rounded-full flex items-center justify-center transition-colors",
                        isOnline ? "bg-green-500" : "bg-gray-400",
                      )}
                    >
                      {isOnline && (
                        <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse opacity-50" />
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-hidden min-w-0">
                    <div className="flex flex-col mb-1">
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "font-medium truncate flex-1 min-w-0",
                            isUnread && "font-bold",
                          )}
                        >
                          {partner.name}
                        </span>
                        {lastMessage && (
                          <span className="text-xs text-muted-foreground whitespace-nowrap ml-2 flex-shrink-0">
                            {formatTimeAgo(new Date(lastMessage.createdAt))}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      {isTyping ? (
                        <p className="text-sm text-primary font-medium animate-pulse">
                          {t("chat.typing")}
                        </p>
                      ) : lastMessage ? (
                        <div
                          className={cn(
                            "max-w-[min(14rem,55vw)] truncate text-sm text-muted-foreground md:max-w-[140px]",
                            isUnread && "text-foreground font-medium",
                          )}
                        >
                          {lastMessage.status === "sending" ? (
                            <span className="italic flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {t("chat.sending")}
                            </span>
                          ) : lastMessage.status === "error" ? (
                            <span className="text-destructive flex items-center gap-1">
                              <AlertCircle className="h-3 w-3" />{" "}
                              {t("chat.failed")}
                            </span>
                          ) : (
                            <>
                              {lastMessage.senderId === session?.user?.id
                                ? `${t("chat.you")}: `
                                : ""}
                              {lastMessage.deleted ? (
                                <span className="italic text-muted-foreground/70">
                                  {t("chat.messageDeleted")}
                                </span>
                              ) : (
                                messagePreview ||
                                (lastMessage.attachments?.length
                                  ? t("chat.sentAttachment")
                                  : t("chat.message"))
                              )}
                            </>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground italic">
                          {t("chat.noMessagesYet")}
                        </p>
                      )}

                      <div className="flex items-center gap-1">
                        {conv.muted && (
                          <BellOff className="h-3 w-3 text-muted-foreground" />
                        )}
                        {isUnread && (
                          <Badge
                            variant="destructive"
                            className="h-5 w-5 p-0 flex items-center justify-center rounded-full text-[10px]"
                          >
                            {conv.unreadCount}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Context Menu Trigger (visible on hover) */}
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-full bg-background border shadow-sm hover:bg-muted"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem
                          onClick={(e) =>
                            handleAction(e, "mark_unread", conv.id)
                          }
                        >
                          <Mail className="mr-2 h-4 w-4" />{" "}
                          {t("chat.markAsUnread")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) =>
                            handleAction(
                              e,
                              conv.muted ? "unmute" : "mute",
                              conv.id,
                            )
                          }
                        >
                          {conv.muted ? (
                            <Bell className="mr-2 h-4 w-4" />
                          ) : (
                            <BellOff className="mr-2 h-4 w-4" />
                          )}
                          {conv.muted
                            ? t("chat.unmuteNotifications")
                            : t("chat.muteNotifications")}
                        </DropdownMenuItem>
                        <div className="h-px bg-border my-1" />
                        <DropdownMenuItem
                          onClick={(e) =>
                            handleAction(e, "audio_call", conv.id)
                          }
                        >
                          <Phone className="mr-2 h-4 w-4" />{" "}
                          {t("chat.audioCall")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) =>
                            handleAction(e, "video_call", conv.id)
                          }
                        >
                          <Video className="mr-2 h-4 w-4" />{" "}
                          {t("chat.videoChat")}
                        </DropdownMenuItem>
                        <div className="h-px bg-border my-1" />
                        <DropdownMenuItem
                          onClick={(e) =>
                            handleAction(
                              e,
                              conv.archived ? "unarchive" : "archive",
                              conv.id,
                            )
                          }
                        >
                          <Archive className="mr-2 h-4 w-4" />{" "}
                          {conv.archived
                            ? t("chat.unarchiveChat")
                            : t("chat.archiveChat")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => handleAction(e, "delete", conv.id)}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />{" "}
                          {t("chat.deleteChat")}
                        </DropdownMenuItem>

                        {conv.type === "GROUP" && (
                          <DropdownMenuItem
                            onClick={(e) => handleAction(e, "leave", conv.id)}
                            className="text-destructive focus:text-destructive"
                          >
                            <LogOut className="mr-2 h-4 w-4" />{" "}
                            {t("chat.leaveGroup")}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chat.deleteChat")}</DialogTitle>
            <DialogDescription>
              {t("chat.deleteChatDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              {t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
