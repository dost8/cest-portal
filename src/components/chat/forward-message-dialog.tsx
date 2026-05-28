"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSession } from "next-auth/react";
import { Search, Check, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

interface User {
  id: string;
  name: string;
  avatar?: string;
  email: string;
}

interface Conversation {
  id: string;
  type: "DIRECT" | "GROUP";
  name?: string;
  participants: { user: User }[];
  lastMessageAt: string;
}

interface ForwardMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onForward: (targetIds: string[]) => Promise<void>;
  messageContent?: string | null;
  attachmentCount?: number;
}

export function ForwardMessageDialog({
  open,
  onOpenChange,
  onForward,
  messageContent,
  attachmentCount,
}: ForwardMessageDialogProps) {
  const { data: session } = useSession();
  const { t } = useTranslation();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState<
    { id: string; type: "user" | "conversation" }[]
  >([]);
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchConversations = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/chat/conversations");
      const data = await res.json();
      if (Array.isArray(data)) {
        setConversations(data);
      }
    } catch (e) {
      logger.error(e);
    }
    setIsLoading(false);
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch(
        `/api/chat/users?q=${encodeURIComponent(search)}`,
      );
      const data = await res.json();
      if (Array.isArray(data)) {
        setUsers(data.filter((u: User) => u.id !== session?.user?.id));
      }
    } catch (e) {
      logger.error(e);
    }
  };

  useEffect(() => {
    if (open) {
      fetchConversations();
    } else {
      setSearch("");
      setSelectedItems([]);
    }
  }, [open]);

  useEffect(() => {
    if (open && search) {
      fetchUsers();
    }
  }, [search, open]);

  const toggleSelection = (id: string, type: "user" | "conversation") => {
    const exists = selectedItems.some((i) => i.id === id && i.type === type);
    if (exists) {
      setSelectedItems((prev) =>
        prev.filter((i) => !(i.id === id && i.type === type)),
      );
    } else {
      setSelectedItems((prev) => [...prev, { id, type }]);
    }
  };

  const handleSend = async () => {
    if (selectedItems.length === 0) return;
    setIsSending(true);

    const targetConversationIds: string[] = [];
    const processedUserIds = new Set<string>();

    // First process explicit conversation selections
    for (const item of selectedItems) {
      if (item.type === "conversation") {
        targetConversationIds.push(item.id);
      }
    }

    // Then process user selections
    for (const item of selectedItems) {
      if (item.type === "user") {
        // Reuse an existing direct conversation.
        // (and check if we haven't already added it via conversation selection)
        const existingConv = conversations.find(
          (c) =>
            c.type === "DIRECT" &&
            c.participants.some((p) => p.user.id === item.id),
        );

        if (existingConv) {
          if (!targetConversationIds.includes(existingConv.id)) {
            targetConversationIds.push(existingConv.id);
          }
        } else {
          // Create new conversation
          try {
            const res = await fetch("/api/chat/conversations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                participantIds: [item.id],
                type: "DIRECT",
              }),
            });
            if (res.ok) {
              const newConv = await res.json();
              targetConversationIds.push(newConv.id);
            }
          } catch (e) {
            logger.error(e);
          }
        }
      }
    }

    await onForward(targetConversationIds);
    setIsSending(false);
    onOpenChange(false);
  };

  const getPartner = (conv: Conversation) => {
    if (conv.type === "GROUP")
      return { name: conv.name || t("chat.groupChat"), avatar: null };
    const partner = conv.participants.find(
      (p) => p.user.id !== session?.user?.id,
    )?.user;
    return partner || { name: t("chat.unknown"), avatar: null };
  };

  // Filter conversations based on search
  const filteredConversations = conversations.filter((c) => {
    const partner = getPartner(c);
    return partner.name.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("chat.forwardMessage")}</DialogTitle>
        </DialogHeader>

        <div className="bg-muted/30 p-3 rounded-md text-sm italic border mb-2 text-muted-foreground truncate">
          {messageContent ||
            (attachmentCount
              ? t("chat.attachmentCount", { count: attachmentCount })
              : t("chat.message"))}
        </div>

        <div className="relative">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t("chat.searchPeopleOrGroups")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>

        <ScrollArea className="h-[300px]">
          <div className="space-y-1 pr-4">
            {search && users.length > 0 && (
              <>
                <div className="text-xs font-semibold text-muted-foreground mb-1 mt-2">
                  {t("chat.people")}
                </div>
                {users.map((user) => {
                  const isSelected = selectedItems.some(
                    (i) => i.id === user.id && i.type === "user",
                  );
                  return (
                    <div
                      key={user.id}
                      onClick={() => toggleSelection(user.id, "user")}
                      className={cn(
                        "flex items-center gap-3 p-2 rounded-md cursor-pointer transition-colors",
                        isSelected ? "bg-primary/10" : "hover:bg-accent",
                      )}
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={user.avatar} />
                        <AvatarFallback>{user.name[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <div className="font-medium text-sm">{user.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {user.email}
                        </div>
                      </div>
                      {isSelected && <Check className="h-4 w-4 text-primary" />}
                    </div>
                  );
                })}
              </>
            )}

            <div className="text-xs font-semibold text-muted-foreground mb-1 mt-2">
              {t("chat.recentChats")}
            </div>
            {filteredConversations.map((conv) => {
              const partner = getPartner(conv);
              const isSelected = selectedItems.some(
                (i) => i.id === conv.id && i.type === "conversation",
              );
              return (
                <div
                  key={conv.id}
                  onClick={() => toggleSelection(conv.id, "conversation")}
                  className={cn(
                    "flex items-center gap-3 p-2 rounded-md cursor-pointer transition-colors",
                    isSelected ? "bg-primary/10" : "hover:bg-accent",
                  )}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={partner.avatar || undefined} />
                    <AvatarFallback>{partner.name[0]}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="font-medium text-sm">{partner.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {conv.type === "GROUP"
                        ? t("chat.group")
                        : t("chat.directMessage")}{" "}
                      -{" "}
                      {t("chat.timeAgo", {
                        time: formatDistanceToNow(new Date(conv.lastMessageAt)),
                      })}
                    </div>
                  </div>
                  {isSelected && <Check className="h-4 w-4 text-primary" />}
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleSend}
            disabled={selectedItems.length === 0 || isSending}
          >
            {isSending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            {t("chat.forward")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
