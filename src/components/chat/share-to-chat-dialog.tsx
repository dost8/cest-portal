"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Search, Share2, Check } from "lucide-react";
import { useSession } from "next-auth/react";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

interface ShareToChatDialogProps {
  title: string;
  description: string;
  link: string;
  metadata?: {
    code?: string;
    status?: string;
    province?: string;
  };
  trigger?: React.ReactNode;
}

interface Conversation {
  id: string;
  type: "DIRECT" | "GROUP";
  name?: string;
  participants: {
    user: {
      id: string;
      name: string;
      avatar?: string;
    };
  }[];
}

export function ShareToChatDialog({
  title,
  description,
  link,
  metadata,
  trigger,
}: ShareToChatDialogProps) {
  const { data: session } = useSession();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open && conversations.length === 0) {
      setLoading(true);
      fetch("/api/chat/conversations")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setConversations(data);
          }
        })
        .finally(() => setLoading(false));
    }
  }, [open]);

  const filteredConversations = conversations.filter((c) => {
    if (c.type === "GROUP") {
      return c.name?.toLowerCase().includes(search.toLowerCase());
    }
    const partner = c.participants.find(
      (p) => p.user.id !== session?.user?.id,
    )?.user;
    return partner?.name.toLowerCase().includes(search.toLowerCase());
  });

  const handleShare = async () => {
    if (!selectedId) return;

    setSending(true);
    try {
      // Construct HTML Card
      const cardHtml = `
        ${comment ? `<p>${comment}</p>` : ""}
        <a href="${link}" style="display: block; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; text-decoration: none !important; color: inherit; background-color: #f8fafc; margin-top: 8px;">
          <div style="font-weight: 600; font-size: 14px; color: #0f172a; margin-bottom: 4px;">${title}</div>
          <div style="font-size: 12px; color: #64748b; font-family: var(--font-inter), sans-serif;">
            ${metadata?.code ? `<span style="display: inline-block; background: #e2e8f0; padding: 2px 6px; border-radius: 4px; margin-right: 6px; font-family: var(--font-inter), sans-serif; font-size: 12px; font-weight: 600; color: #334155;">${metadata.code}</span>` : ""}
            ${metadata?.province ? `<span>${metadata.province}</span>` : ""}
            ${metadata?.status ? `<span style="float: right; font-weight: 500;">${metadata.status}</span>` : ""}
          </div>
          ${description ? `<div style="font-size: 12px; color: #475569; margin-top: 6px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${description}</div>` : ""}
        </a>
      `;

      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedId,
          content: cardHtml,
        }),
      });

      if (res.ok) {
        toast({
          title: t("chat.sharedSuccessfully"),
          description: t("chat.sharedSuccessfullyDescription"),
        });
        setOpen(false);
        setComment("");
        setSelectedId(null);
      } else {
        toast({ title: t("chat.failedToShare"), variant: "destructive" });
      }
    } catch (e) {
      logger.error(e);
      toast({ title: t("chat.errorSharing"), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Share2 className="mr-2 h-4 w-4" />
            {t("chat.share")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("chat.shareToChat")}</DialogTitle>
          <DialogDescription>
            {t("chat.shareToChatDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Input
            placeholder={t("chat.searchPeopleOrGroups")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9"
          />

          <ScrollArea className="h-[200px] border rounded-md">
            {loading ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin mr-2" />{" "}
                {t("common.loading")}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                {t("chat.noConversations")}
              </div>
            ) : (
              <div className="p-2 space-y-1">
                {filteredConversations.map((c) => {
                  const partner = c.participants.find(
                    (p) => p.user.id !== session?.user?.id,
                  )?.user;
                  const name =
                    c.type === "GROUP"
                      ? c.name
                      : partner?.name || t("chat.unknown");
                  const avatar = partner?.avatar; // For group, maybe show group icon?

                  return (
                    <button
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className={cn(
                        "w-full flex items-center gap-3 p-2 rounded-md transition-colors text-left",
                        selectedId === c.id
                          ? "bg-primary/10"
                          : "hover:bg-muted",
                      )}
                    >
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={avatar} />
                        <AvatarFallback>{name?.[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 overflow-hidden">
                        <div className="font-medium text-sm truncate">
                          {name}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {c.type === "GROUP"
                            ? t("chat.memberCount", {
                                count: c.participants.length,
                              })
                            : t("chat.directMessage")}
                        </div>
                      </div>
                      {selectedId === c.id && (
                        <Check className="h-4 w-4 text-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </ScrollArea>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("chat.addCommentOptional")}
            </label>
            <Input
              placeholder={t("chat.commentPlaceholder")}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={handleShare} disabled={!selectedId || sending}>
            {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("chat.share")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
