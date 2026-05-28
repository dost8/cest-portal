"use client";

import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { UserPlus, LogOut, File } from "lucide-react";
import { useSession } from "next-auth/react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Download,
  ChevronRight,
  Settings,
  Image as ImageIcon,
  Shield,
  Bell,
  Palette,
  ThumbsUp,
  Edit3,
  Search,
  Pin,
  Lock,
  FileText,
  BellOff,
  Clock,
  Eye,
  Ban,
  MinusCircle,
  TriangleAlert,
  Type,
  Sparkles,
  Loader2,
} from "lucide-react";
import { ImageLightbox } from "./image-lightbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import ReactMarkdown from "react-markdown";
import { ChatSettingsDialog } from "./chat-settings-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Check, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { DEFAULT_CHAT_PREFERENCES } from "@/lib/chat-preferences";

interface Participant {
  user: {
    id: string;
    name: string;
    avatar?: string;
    email: string;
    lastActiveAt?: string | Date;
  };
  joinedAt: string;
  nickname?: string;
  muted?: boolean;
}

interface ChatUserSearchResult {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  role?: string;
}

interface ChatMediaItem {
  id: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

const formatTimeAgo = (date: Date) => {
  return formatDistanceToNow(date, { addSuffix: true });
};

interface ChatInfoProps {
  conversationId: string;
  participants: Participant[];
  type: "DIRECT" | "GROUP";
  name?: string;
  createdAt: string;
  onUpdate?: () => void;
  className?: string;
  onSearch?: () => void;
  onViewPinned?: () => void;
  onlineUsers?: Set<string>;
  theme?: string;
  emoji?: string;
  onConversationExit?: () => void;
}

import { supabaseClient } from "@/lib/supabase-client";
import { logger } from "@/lib/logger";

// ... inside component ...

export function ChatInfo({
  conversationId,
  participants,
  type,
  name,
  createdAt,
  onUpdate,
  className,
  onSearch,
  onViewPinned,
  onlineUsers,
  theme,
  emoji,
  onConversationExit,
}: ChatInfoProps) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [media, setMedia] = useState<ChatMediaItem[]>([]);
  const [files, setFiles] = useState<ChatMediaItem[]>([]);
  const [mediaCursor, setMediaCursor] = useState<string | undefined>();
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [users, setUsers] = useState<ChatUserSearchResult[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<ChatUserSearchResult[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  // Settings State
  const [settingsMode, setSettingsMode] = useState<
    "theme" | "emoji" | "nicknames" | null
  >(null);

  // AI Summary state
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  // Read Receipts State
  const [readReceipts, setReadReceipts] = useState(
    DEFAULT_CHAT_PREFERENCES.readReceipts,
  );
  const [isSavingReadReceipts, setIsSavingReadReceipts] = useState(false);

  const handleSummarize = async () => {
    setIsSummarizing(true);
    setSummary(null);
    try {
      const res = await fetch("/api/chat/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId }),
      });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
      }
    } catch (e) {
      logger.error(e);
    } finally {
      setIsSummarizing(false);
    }
  };

  const fetchAttachments = useCallback(
    async (cursor?: string, append = false) => {
      setIsLoadingMedia(true);
      try {
        const params = new URLSearchParams({ limit: "60" });
        if (cursor) params.set("cursor", cursor);
        const res = await fetch(
          `/api/chat/conversations/${conversationId}/media?${params.toString()}`,
        );
        if (res.ok) {
          const data = await res.json();
          setMedia((current) =>
            append ? [...current, ...(data.media || [])] : data.media || [],
          );
          setFiles((current) =>
            append ? [...current, ...(data.files || [])] : data.files || [],
          );
          setMediaCursor(data.nextCursor);
        }
      } catch (e) {
        logger.error(e);
      } finally {
        setIsLoadingMedia(false);
      }
    },
    [conversationId],
  );

  useEffect(() => {
    fetchAttachments();

    // Subscribe to new messages (with attachments)
    const channel = supabaseClient
      .channel(`chat-info:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "Message",
          filter: `conversationId=eq.${conversationId}`,
        },
        async (payload) => {
          // Ideally we check if payload.new has attachments, but Supabase payload might not include relations.
          // However, we can just refetch attachments on any new message for now.
          // Optimally: check if we can filter by 'attachments' existence but that's complex in realtime filter.
          // Simple approach: Debounce refetch.
          fetchAttachments();
        },
      )
      .subscribe();

    return () => {
      supabaseClient.removeChannel(channel);
    };
  }, [conversationId, fetchAttachments]);

  useEffect(() => {
    const fetchChatPreferences = async () => {
      try {
        const res = await fetch("/api/chat/preferences", { cache: "no-store" });
        if (!res.ok) {
          throw new Error("Failed to fetch chat preferences");
        }

        const data = await res.json();
        if (typeof data?.readReceipts === "boolean") {
          setReadReceipts(data.readReceipts);
        }
      } catch (e) {
        logger.error(e);
      }
    };

    fetchChatPreferences();
  }, []);

  useEffect(() => {
    if (isAddMemberOpen) {
      setUserSearch("");
      setUsers([]);
      setSelectedUsers([]);
    }
  }, [isAddMemberOpen]);

  useEffect(() => {
    const searchUsers = async () => {
      if (!userSearch.trim()) {
        setUsers([]);
        return;
      }
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/chat/users?q=${encodeURIComponent(userSearch)}`,
        );
        if (res.ok) {
          const data = await res.json();
          const existingIds = new Set(participants.map((p) => p.user.id));
          setUsers(
            data.filter((u: ChatUserSearchResult) => !existingIds.has(u.id)),
          );
        }
      } catch (e) {
        logger.error(e);
      } finally {
        setIsSearching(false);
      }
    };

    const timeoutId = setTimeout(searchUsers, 300);
    return () => clearTimeout(timeoutId);
  }, [userSearch, participants]);

  const toggleUserSelection = (user: ChatUserSearchResult) => {
    setSelectedUsers((prev) =>
      prev.some((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, user],
    );
  };

  const handleAddMembers = async () => {
    if (selectedUsers.length === 0) return;
    setIsLoading(true);
    try {
      const responses = await Promise.all(
        selectedUsers.map((user) =>
          fetch(`/api/chat/conversations/${conversationId}/participants`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: user.email }),
          }),
        ),
      );

      const failedResponse = responses.find((response) => !response.ok);
      if (failedResponse) {
        throw new Error("Failed to add one or more members");
      }

      setIsAddMemberOpen(false);
      onUpdate?.();
      setUserSearch("");
      setSelectedUsers([]);
    } catch (e) {
      logger.error(e);
      toast({
        title: t("chat.addMembersFailed"),
        description: t("chat.addMembersFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeaveGroup = async () => {
    try {
      const res = await fetch(
        `/api/chat/conversations/${conversationId}/participants`,
        {
          method: "DELETE",
        },
      );
      if (!res.ok) {
        throw new Error("Failed to leave group");
      }
      toast({
        title: t("chat.leftGroup"),
        description: t("chat.leftGroupDescription"),
      });
      onConversationExit?.();
      onUpdate?.();
    } catch (e) {
      logger.error(e);
      toast({
        title: t("chat.leaveGroupFailed"),
        description: t("chat.leaveGroupFailedDescription"),
        variant: "destructive",
      });
    }
  };

  const [isBlockConfirmOpen, setIsBlockConfirmOpen] = useState(false);

  const handleBlockUser = async () => {
    if (type !== "DIRECT") return;
    const partner = participants.find((p) => p.user.id !== session?.user?.id);
    if (!partner) return;

    setIsBlockConfirmOpen(true);
  };

  const confirmBlock = async () => {
    const partner = participants.find((p) => p.user.id !== session?.user?.id);
    if (!partner) return;

    try {
      const res = await fetch("/api/chat/users/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: partner.user.id,
          action: "block",
        }),
      });
      if (!res.ok) {
        throw new Error("Failed to block user");
      }
      toast({
        title: t("chat.userBlocked"),
        description: t("chat.userBlockedDescription", {
          name: partner.user.name,
        }),
      });
      onConversationExit?.();
      onUpdate?.();
    } catch (e) {
      logger.error(e);
      toast({
        title: t("chat.blockFailed"),
        description: t("chat.blockFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setIsBlockConfirmOpen(false);
    }
  };

  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    // Initialize muted state
    const me = participants.find((p) => p.user.id === session?.user?.id);
    if (me?.muted !== undefined) {
      setIsMuted(me.muted);
    } else if (me?.nickname === "muted") {
      // Fallback for older logic if any
      setIsMuted(true);
    }
  }, [participants, session?.user?.id]);

  const handleMute = async (shouldMute: boolean) => {
    try {
      await fetch(`/api/chat/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: shouldMute ? "mute" : "unmute" }),
      });
      setIsMuted(shouldMute);
      onUpdate?.();
    } catch (e) {
      logger.error(e);
    }
  };

  const handleReadReceiptsToggle = async (checked: boolean) => {
    const previous = readReceipts;
    setReadReceipts(checked);
    setIsSavingReadReceipts(true);

    try {
      const res = await fetch("/api/chat/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readReceipts: checked }),
      });

      if (!res.ok) {
        throw new Error("Failed to update chat preferences");
      }

      window.dispatchEvent(
        new CustomEvent("chat-preferences-updated", {
          detail: { readReceipts: checked },
        }),
      );
    } catch (e) {
      logger.error(e);
      setReadReceipts(previous);
      toast({
        title: t("chat.updateFailed"),
        description: t("chat.readReceiptsUpdateFailed"),
        variant: "destructive",
      });
    } finally {
      setIsSavingReadReceipts(false);
    }
  };

  return (
    <div className={`flex flex-col h-full ${className}`}>
      <div className="flex flex-col items-center py-6 gap-2">
        <div className="relative">
          <Avatar className="h-24 w-24">
            <AvatarImage src="" />
            <AvatarFallback className="text-3xl">
              {name?.[0]?.toUpperCase() || "C"}
            </AvatarFallback>
          </Avatar>
          <div
            className={cn(
              "absolute bottom-1 right-1 w-6 h-6 border-4 border-background rounded-full flex items-center justify-center transition-colors",
              (() => {
                const partner =
                  type === "DIRECT"
                    ? participants.find((p) => p.user.id !== session?.user?.id)
                    : null;
                const isOnline =
                  partner &&
                  (onlineUsers?.has(partner.user.id) ||
                    (partner.user.lastActiveAt &&
                      new Date(partner.user.lastActiveAt).getTime() >
                        Date.now() - 120000));
                return isOnline ? "bg-green-500" : "bg-gray-400";
              })(),
            )}
          >
            {(() => {
              const partner =
                type === "DIRECT"
                  ? participants.find((p) => p.user.id !== session?.user?.id)
                  : null;
              const isOnline =
                partner &&
                (onlineUsers?.has(partner.user.id) ||
                  (partner.user.lastActiveAt &&
                    new Date(partner.user.lastActiveAt).getTime() >
                      Date.now() - 120000));
              return (
                isOnline && (
                  <div className="w-3 h-3 bg-white rounded-full animate-pulse opacity-50" />
                )
              );
            })()}
          </div>
        </div>
        <div className="text-center">
          <h2 className="font-semibold text-xl">
            {type === "DIRECT"
              ? participants.find((p) => p.user.id !== session?.user?.id)
                  ?.nickname || name
              : name}
          </h2>
          {type === "DIRECT" && (
            <p className="text-sm text-muted-foreground">
              {(() => {
                const partner = participants.find(
                  (p) => p.user.id !== session?.user?.id,
                );
                const isOnline =
                  partner &&
                  (onlineUsers?.has(partner.user.id) ||
                    (partner.user.lastActiveAt &&
                      new Date(partner.user.lastActiveAt).getTime() >
                        Date.now() - 120000));
                if (isOnline)
                  return (
                    <span className="text-green-500">
                      {t("chat.activeNow")}
                    </span>
                  );
                if (partner?.user.lastActiveAt)
                  return t("chat.activeAgo", {
                    time: formatTimeAgo(new Date(partner.user.lastActiveAt)),
                  });
                return t("chat.offline");
              })()}
            </p>
          )}
        </div>

        <div className="flex gap-8 mt-6">
          <div
            className="flex flex-col items-center gap-2 cursor-pointer group"
            onClick={() => handleMute(!isMuted)}
          >
            <div className="w-10 h-10 rounded-full bg-muted group-hover:bg-muted/80 flex items-center justify-center transition-colors">
              {isMuted ? (
                <BellOff className="h-5 w-5 text-destructive" />
              ) : (
                <Bell className="h-5 w-5" />
              )}
            </div>
            <span className="text-xs font-medium">
              {isMuted ? t("chat.unmute") : t("chat.mute")}
            </span>
          </div>
          <div
            className="flex flex-col items-center gap-2 cursor-pointer group"
            onClick={onSearch}
          >
            <div className="w-10 h-10 rounded-full bg-muted group-hover:bg-muted/80 flex items-center justify-center transition-colors">
              <Search className="h-5 w-5" />
            </div>
            <span className="text-xs font-medium">{t("common.search")}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <Accordion type="single" collapsible className="w-full">
          {/* ... AI Assist ... */}
          <AccordionItem value="ai-assist" className="border-b-0">
            <AccordionTrigger className="hover:no-underline py-3 px-4 text-sm font-semibold hover:bg-muted/50">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                {t("chat.aiAssistant")}
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="px-4 py-2 space-y-3">
                <p className="text-xs text-muted-foreground">
                  {t("chat.summaryHelp")}
                </p>
                {!summary ? (
                  <Button
                    variant="outline"
                    className="w-full justify-start gap-2"
                    onClick={handleSummarize}
                    disabled={isSummarizing}
                  >
                    {isSummarizing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {t("chat.summarizeChat")}
                  </Button>
                ) : (
                  <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                    <div className="bg-muted/50 p-3 rounded-md text-sm border">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold text-xs uppercase text-muted-foreground">
                          {t("chat.summary")}
                        </h4>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4"
                          onClick={() => setSummary(null)}
                        >
                          <ChevronRight className="h-3 w-3 rotate-90" />
                        </Button>
                      </div>
                      <div className="prose prose-sm dark:prose-invert text-xs">
                        <ReactMarkdown>{summary}</ReactMarkdown>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs"
                      onClick={() => setSummary(null)}
                    >
                      {t("chat.clearSummary")}
                    </Button>
                  </div>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="chat-info" className="border-b-0">
            <AccordionTrigger className="hover:no-underline py-3 px-4 text-sm font-semibold hover:bg-muted/50">
              {t("chat.chatInfo")}
            </AccordionTrigger>
            <AccordionContent>
              <div className="px-2">
                <div
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                  onClick={onViewPinned}
                >
                  <div className="w-8 flex justify-center">
                    <Pin className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <span className="text-sm font-medium">
                    {t("chat.viewPinnedMessages")}
                  </span>
                </div>
                {type === "GROUP" && (
                  <>
                    <Dialog
                      open={isAddMemberOpen}
                      onOpenChange={setIsAddMemberOpen}
                    >
                      <DialogTrigger asChild>
                        <div className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                          <div className="w-8 flex justify-center">
                            <UserPlus className="h-5 w-5 text-muted-foreground" />
                          </div>
                          <span className="text-sm font-medium">
                            {t("chat.addMember")}
                          </span>
                        </div>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-[425px]">
                        <DialogHeader>
                          <DialogTitle>{t("chat.addMembers")}</DialogTitle>
                        </DialogHeader>
                        <div className="py-4 space-y-4">
                          <div className="relative">
                            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                              placeholder={t("chat.searchUsers")}
                              value={userSearch}
                              onChange={(e) => setUserSearch(e.target.value)}
                              className="pl-8"
                            />
                          </div>

                          {selectedUsers.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-2">
                              {selectedUsers.map((user) => (
                                <Badge
                                  key={user.id}
                                  variant="secondary"
                                  className="flex items-center gap-1"
                                >
                                  {user.name}
                                  <X
                                    className="h-3 w-3 cursor-pointer"
                                    onClick={() => toggleUserSelection(user)}
                                  />
                                </Badge>
                              ))}
                            </div>
                          )}

                          <ScrollArea className="h-[200px] w-full rounded-md border p-2">
                            {isSearching ? (
                              <div className="flex justify-center p-4">
                                <Loader2 className="h-4 w-4 animate-spin" />
                              </div>
                            ) : users.length === 0 ? (
                              <div className="text-center text-muted-foreground p-4 text-sm">
                                {userSearch
                                  ? t("chat.noUsersFound")
                                  : t("chat.searchUsersToAdd")}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {users.map((user) => {
                                  const isSelected = selectedUsers.some(
                                    (u) => u.id === user.id,
                                  );
                                  return (
                                    <div
                                      key={user.id}
                                      className={`flex items-center gap-3 p-2 rounded-md cursor-pointer hover:bg-accent ${isSelected ? "bg-accent" : ""}`}
                                      onClick={() => toggleUserSelection(user)}
                                    >
                                      <Avatar className="h-8 w-8">
                                        <AvatarImage
                                          src={user.avatar || undefined}
                                        />
                                        <AvatarFallback>
                                          {user.name?.[0]}
                                        </AvatarFallback>
                                      </Avatar>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium truncate">
                                          {user.name}
                                        </p>
                                        <p className="text-xs text-muted-foreground truncate">
                                          {user.email}
                                        </p>
                                      </div>
                                      {isSelected && (
                                        <Check className="h-4 w-4 text-primary" />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </ScrollArea>
                        </div>
                        <DialogFooter>
                          <Button
                            onClick={handleAddMembers}
                            disabled={isLoading || selectedUsers.length === 0}
                          >
                            {isLoading
                              ? t("chat.adding")
                              : t("chat.addSelected")}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <div className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer text-destructive">
                          <div className="w-8 flex justify-center">
                            <LogOut className="h-5 w-5" />
                          </div>
                          <span className="text-sm font-medium">
                            {t("chat.leaveGroup")}
                          </span>
                        </div>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            {t("chat.leaveGroup")}
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            {t("chat.leaveGroupDescription")}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>
                            {t("common.cancel")}
                          </AlertDialogCancel>
                          <AlertDialogAction
                            onClick={handleLeaveGroup}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            {t("chat.leave")}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="customize" className="border-b-0">
            <AccordionTrigger className="hover:no-underline py-3 px-4 text-sm font-semibold hover:bg-muted/50">
              {t("chat.customizeChat")}
            </AccordionTrigger>
            <AccordionContent>
              <div className="px-2">
                <div
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                  onClick={() => setSettingsMode("theme")}
                >
                  <div className="w-8 flex justify-center">
                    <Palette className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <span className="text-sm font-medium">
                    {t("chat.changeTheme")}
                  </span>
                </div>
                <div
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                  onClick={() => setSettingsMode("emoji")}
                >
                  <div className="w-8 flex justify-center">
                    <ThumbsUp className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <span className="text-sm font-medium">
                    {t("chat.changeEmoji")}
                  </span>
                </div>
                <div
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                  onClick={() => setSettingsMode("nicknames")}
                >
                  <div className="w-8 flex justify-center">
                    <Type className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <span className="text-sm font-medium">
                    {t("chat.editNicknames")}
                  </span>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="media" className="border-b-0">
            <AccordionTrigger className="hover:no-underline py-3 px-4 text-sm font-semibold hover:bg-muted/50">
              {t("chat.mediaAndFiles")}
            </AccordionTrigger>
            <AccordionContent>
              <div className="px-2">
                <Dialog>
                  <DialogTrigger asChild>
                    <div className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                      <div className="w-8 flex justify-center">
                        <ImageIcon className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <span className="text-sm font-medium">
                        {t("chat.media")}
                      </span>
                    </div>
                  </DialogTrigger>
                  <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>{t("chat.media")}</DialogTitle>
                    </DialogHeader>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-4">
                      {media.length === 0 ? (
                        <div className="col-span-full text-center text-muted-foreground py-8">
                          {t("chat.noMediaShared")}
                        </div>
                      ) : (
                        media.map((item) => (
                          <div
                            key={item.id}
                            className="aspect-square bg-muted rounded-md overflow-hidden relative group"
                          >
                            <ImageLightbox
                              src={item.fileUrl}
                              alt={item.fileName}
                              className="w-full h-full object-cover cursor-pointer hover:opacity-90 transition-opacity"
                            />
                          </div>
                        ))
                      )}
                    </div>
                    {mediaCursor ? (
                      <div className="mt-4 flex justify-center">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isLoadingMedia}
                          onClick={() => fetchAttachments(mediaCursor, true)}
                        >
                          {isLoadingMedia
                            ? t("common.loading")
                            : t("chat.loadMore")}
                        </Button>
                      </div>
                    ) : null}
                  </DialogContent>
                </Dialog>

                <Dialog>
                  <DialogTrigger asChild>
                    <div className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                      <div className="w-8 flex justify-center">
                        <FileText className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <span className="text-sm font-medium">
                        {t("chat.files")}
                      </span>
                    </div>
                  </DialogTrigger>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle>{t("chat.files")}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-2 mt-4">
                      {files.length === 0 ? (
                        <div className="text-center text-muted-foreground py-8">
                          {t("chat.noFilesShared")}
                        </div>
                      ) : (
                        files.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center gap-3 p-2 rounded-md border hover:bg-muted/50 transition-colors"
                          >
                            <div className="h-8 w-8 bg-muted rounded flex items-center justify-center">
                              <File className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">
                                {file.fileName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {(file.fileSize / 1024).toFixed(1)} KB •{" "}
                                {format(new Date(file.createdAt), "MMM d")}
                              </p>
                            </div>
                            <a
                              href={file.fileUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                            </a>
                          </div>
                        ))
                      )}
                    </div>
                    {mediaCursor ? (
                      <DialogFooter className="mt-4">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isLoadingMedia}
                          onClick={() => fetchAttachments(mediaCursor, true)}
                        >
                          {isLoadingMedia
                            ? t("common.loading")
                            : t("chat.loadMore")}
                        </Button>
                      </DialogFooter>
                    ) : null}
                  </DialogContent>
                </Dialog>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="privacy" className="border-b-0">
            <AccordionTrigger className="hover:no-underline py-3 px-4 text-sm font-semibold hover:bg-muted/50">
              {t("chat.privacyAndSupport")}
            </AccordionTrigger>
            <AccordionContent>
              <div className="px-2">
                <div
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                  onClick={() => handleMute(!isMuted)}
                >
                  <div className="w-8 flex justify-center">
                    {isMuted ? (
                      <Bell className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <BellOff className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <span className="text-sm font-medium">
                    {isMuted
                      ? t("chat.unmuteNotifications")
                      : t("chat.muteNotifications")}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                  <div className="flex items-center gap-3">
                    <div className="w-8 flex justify-center">
                      <Eye className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <span className="text-sm font-medium">
                      {t("chat.readReceipts")}
                    </span>
                  </div>
                  <Switch
                    checked={readReceipts}
                    onCheckedChange={handleReadReceiptsToggle}
                    aria-label={t("chat.toggleReadReceipts")}
                    disabled={isSavingReadReceipts}
                  />
                </div>

                {type === "DIRECT" && (
                  <div
                    className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer text-destructive"
                    onClick={handleBlockUser}
                  >
                    <div className="w-8 flex justify-center">
                      <MinusCircle className="h-5 w-5" />
                    </div>
                    <span className="text-sm font-medium">
                      {t("chat.block")}
                    </span>
                  </div>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>

      <ChatSettingsDialog
        open={!!settingsMode}
        onOpenChange={(open) => !open && setSettingsMode(null)}
        conversationId={conversationId}
        initialTheme={theme}
        initialEmoji={emoji}
        participants={participants}
        onUpdate={() => onUpdate?.()}
        mode={settingsMode || "theme"}
      />

      <Dialog open={isBlockConfirmOpen} onOpenChange={setIsBlockConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chat.blockUser")}</DialogTitle>
            <DialogDescription>
              {t("chat.blockUserDescription", {
                name:
                  participants.find((p) => p.user.id !== session?.user?.id)
                    ?.user.name || t("chat.thisUser"),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsBlockConfirmOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" onClick={confirmBlock}>
              {t("chat.block")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
