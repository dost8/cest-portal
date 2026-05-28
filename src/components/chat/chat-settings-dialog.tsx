"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

const THEMES = [
  { id: "blue", color: "bg-blue-600", label: "Ocean" },
  { id: "violet", color: "bg-violet-600", label: "Lavender" },
  { id: "rose", color: "bg-rose-600", label: "Rose" },
  { id: "orange", color: "bg-orange-500", label: "Sunset" },
  { id: "green", color: "bg-green-600", label: "Forest" },
  { id: "slate", color: "bg-slate-600", label: "Graphite" },
];

const EMOJI_OPTIONS = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "😡",
  "🔥",
  "🎉",
  "👋",
  "🙏",
];

interface Participant {
  user: {
    id: string;
    name: string;
    avatar?: string;
  };
  nickname?: string;
}

interface ChatSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string;
  initialTheme?: string;
  initialEmoji?: string;
  participants?: Participant[];
  onUpdate: () => void;
  mode?: "theme" | "emoji" | "nicknames";
}

export function ChatSettingsDialog({
  open,
  onOpenChange,
  conversationId,
  initialTheme,
  initialEmoji,
  participants,
  onUpdate,
  mode = "theme",
}: ChatSettingsDialogProps) {
  const { t } = useTranslation();
  const [theme, setTheme] = useState(initialTheme || "blue");
  const [emoji, setEmoji] = useState(initialEmoji || "👍");
  const [nicknames, setNicknames] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [savingNicknames, setSavingNicknames] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    if (open) {
      setTheme(initialTheme || "blue");
      setEmoji(initialEmoji || "👍");

      const initialNicknames: Record<string, string> = {};
      participants?.forEach((participant) => {
        if (participant.nickname) {
          initialNicknames[participant.user.id] = participant.nickname;
        }
      });
      setNicknames(initialNicknames);
    }
  }, [open, initialTheme, initialEmoji, participants]);

  const handleSaveTheme = async () => {
    setIsLoading(true);
    try {
      await fetch(`/api/chat/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme, emoji }),
      });
      onUpdate();
      onOpenChange(false);
    } catch (error) {
      logger.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveNickname = async (userId: string, newNickname: string) => {
    setSavingNicknames((prev) => ({ ...prev, [userId]: true }));
    try {
      await fetch(`/api/chat/conversations/${conversationId}/participants`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: userId, nickname: newNickname }),
      });
      onUpdate();
    } catch (error) {
      logger.error(error);
    } finally {
      setSavingNicknames((prev) => ({ ...prev, [userId]: false }));
    }
  };

  const getTitle = () => {
    switch (mode) {
      case "theme":
        return t("chat.changeTheme");
      case "emoji":
        return t("chat.changeEmoji");
      case "nicknames":
        return t("chat.editNicknames");
      default:
        return t("chat.customizeChat");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{getTitle()}</DialogTitle>
        </DialogHeader>

        {mode === "theme" && (
          <div className="grid grid-cols-3 gap-4 py-4">
            {THEMES.map((themeOption) => (
              <button
                key={themeOption.id}
                onClick={() => setTheme(themeOption.id)}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-md border-2 p-2 transition-all",
                  theme === themeOption.id
                    ? "border-primary bg-accent"
                    : "border-transparent hover:bg-accent/50",
                )}
              >
                <div
                  className={cn(
                    "h-12 w-12 rounded-full shadow-sm",
                    themeOption.color,
                  )}
                />
                <span className="text-xs font-medium">{themeOption.label}</span>
              </button>
            ))}
          </div>
        )}

        {mode === "emoji" && (
          <div className="grid grid-cols-5 gap-4 py-4">
            {EMOJI_OPTIONS.map((emojiOption) => (
              <button
                key={emojiOption}
                onClick={() => setEmoji(emojiOption)}
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-md border-2 text-2xl transition-all",
                  emoji === emojiOption
                    ? "border-primary bg-accent"
                    : "border-transparent hover:bg-accent/50",
                )}
              >
                {emojiOption}
              </button>
            ))}
          </div>
        )}

        {mode === "nicknames" && (
          <div className="py-4">
            <ScrollArea className="h-[300px] pr-4">
              <div className="space-y-4">
                {participants?.map((participant) => (
                  <div
                    key={participant.user.id}
                    className="flex items-center gap-3"
                  >
                    <Avatar>
                      <AvatarImage src={participant.user.avatar} />
                      <AvatarFallback>
                        {participant.user.name[0]}
                      </AvatarFallback>
                    </Avatar>
                    <div className="relative flex-1 space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        {participant.user.name}
                      </Label>
                      <div className="relative">
                        <Input
                          placeholder={t("chat.setNickname")}
                          value={nicknames[participant.user.id] || ""}
                          onChange={(e) =>
                            setNicknames((prev) => ({
                              ...prev,
                              [participant.user.id]: e.target.value,
                            }))
                          }
                          onBlur={(e) => {
                            if (e.target.value !== participant.nickname) {
                              handleSaveNickname(
                                participant.user.id,
                                e.target.value,
                              );
                            }
                          }}
                          className="pr-8"
                        />
                        {savingNicknames[participant.user.id] && (
                          <div className="absolute right-2 top-2.5">
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        <DialogFooter>
          {mode !== "nicknames" && (
            <Button onClick={handleSaveTheme} disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("common.save")}
            </Button>
          )}
          {mode === "nicknames" && (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t("chat.done")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
