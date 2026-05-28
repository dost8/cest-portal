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
import { Search, Check, Loader2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Conversation } from "./types";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: string;
}

interface NewChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConversationCreated: (conversation: Conversation) => void;
}

export function NewChatDialog({
  open,
  onOpenChange,
  onConversationCreated,
}: NewChatDialogProps) {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [groupName, setGroupName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const { data: session } = useSession();

  useEffect(() => {
    if (open) {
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
      fetchUsers();
    } else {
      // Reset state on close
      setSearch("");
      setSelectedUsers([]);
      setGroupName("");
    }
  }, [open, search, session?.user?.id]);

  const toggleUser = (user: User) => {
    if (selectedUsers.find((u) => u.id === user.id)) {
      setSelectedUsers((prev) => prev.filter((u) => u.id !== user.id));
    } else {
      setSelectedUsers((prev) => [...prev, user]);
    }
  };

  const handleCreate = async () => {
    if (selectedUsers.length === 0) return;

    setIsCreating(true);
    try {
      const res = await fetch("/api/chat/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantIds: selectedUsers.map((u) => u.id),
          type: selectedUsers.length > 1 ? "GROUP" : "DIRECT",
          name: groupName || undefined,
        }),
      });

      if (res.ok) {
        const conversation = await res.json();
        onConversationCreated(conversation);
        onOpenChange(false);
      }
    } catch (e) {
      logger.error(e);
    }
    setIsCreating(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("chat.newChat")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* Group Name Input (Only if multiple users selected) */}
          {selectedUsers.length > 1 && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("chat.groupNameOptional")}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </div>
          )}

          {/* Selected Users Badges */}
          {selectedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
              {selectedUsers.map((user) => (
                <Badge
                  key={user.id}
                  variant="secondary"
                  className="flex items-center gap-1"
                >
                  {user.name}
                  <button
                    onClick={() => toggleUser(user)}
                    className="ml-1 hover:text-destructive"
                  >
                    <span className="sr-only">{t("chat.remove")}</span>×
                  </button>
                </Badge>
              ))}
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("chat.searchUsers")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <ScrollArea className="h-[300px]">
            <div className="space-y-2 pr-4">
              {users.map((user) => {
                const isSelected = !!selectedUsers.find(
                  (u) => u.id === user.id,
                );
                return (
                  <button
                    key={user.id}
                    onClick={() => toggleUser(user)}
                    className={cn(
                      "w-full flex items-center gap-3 p-2 rounded-md transition-colors text-left border border-transparent",
                      isSelected
                        ? "bg-accent border-primary/20"
                        : "hover:bg-accent/50",
                    )}
                  >
                    <div className="relative">
                      <Avatar>
                        <AvatarImage src={user.avatar} />
                        <AvatarFallback>{user.name[0]}</AvatarFallback>
                      </Avatar>
                      {isSelected && (
                        <div className="absolute -top-1 -right-1 bg-primary text-primary-foreground rounded-full p-0.5">
                          <Check className="h-3 w-3" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{user.name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {user.role.replace(/_/g, " ").toUpperCase()}
                      </div>
                    </div>
                  </button>
                );
              })}
              {users.length === 0 && (
                <div className="text-center text-sm text-muted-foreground py-4">
                  {t("chat.noUsersFound")}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleCreate}
            disabled={selectedUsers.length === 0 || isCreating}
          >
            {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {selectedUsers.length > 1
              ? t("chat.createGroup")
              : t("chat.startChat")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
