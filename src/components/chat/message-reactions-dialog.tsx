"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSession } from "next-auth/react";
import { MessageReaction } from "./types";
import { useTranslation } from "@/hooks/use-translation";

interface MessageReactionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reactions: MessageReaction[];
  onRemoveReaction: (emoji: string) => void;
}

export function MessageReactionsDialog({
  open,
  onOpenChange,
  reactions,
  onRemoveReaction,
}: MessageReactionsDialogProps) {
  const { data: session } = useSession();
  const { t } = useTranslation();

  // Group reactions by emoji
  const groupedReactions = reactions.reduce(
    (acc, reaction) => {
      if (!acc[reaction.emoji]) {
        acc[reaction.emoji] = [];
      }
      acc[reaction.emoji].push(reaction);
      return acc;
    },
    {} as Record<string, MessageReaction[]>,
  );

  const emojis = Object.keys(groupedReactions);

  // Sort emojis by count (desc)
  emojis.sort(
    (a, b) => groupedReactions[b].length - groupedReactions[a].length,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] h-[500px] flex flex-col p-0 gap-0 overflow-hidden bg-background">
        <DialogHeader className="p-4 border-b">
          <DialogTitle className="text-center">
            {t("chat.messageReactions")}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="all" className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-2 border-b overflow-x-auto">
            <TabsList className="bg-transparent p-0 h-auto justify-start gap-2 w-max">
              <TabsTrigger
                value="all"
                className="rounded-full bg-muted data-[state=active]:bg-secondary data-[state=active]:text-secondary-foreground px-4 py-1.5 h-auto text-sm border border-transparent data-[state=active]:border-secondary"
              >
                {t("common.all")} {reactions.length}
              </TabsTrigger>
              {emojis.map((emoji) => (
                <TabsTrigger
                  key={emoji}
                  value={emoji}
                  className="rounded-full bg-muted data-[state=active]:bg-secondary data-[state=active]:text-secondary-foreground px-4 py-1.5 h-auto text-sm border border-transparent data-[state=active]:border-secondary flex items-center gap-1"
                >
                  <span>{emoji}</span>
                  <span>{groupedReactions[emoji].length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <ScrollArea className="flex-1">
            <TabsContent value="all" className="m-0 p-0">
              <div className="flex flex-col">
                {reactions.map((reaction) => (
                  <div
                    key={reaction.id}
                    className="flex items-center justify-between p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={reaction.user.avatar || undefined} />
                        <AvatarFallback>
                          {reaction.user.name[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col">
                        <span className="font-medium text-sm">
                          {reaction.user.name}
                        </span>
                        {reaction.userId === session?.user?.id && (
                          <span
                            className="text-xs text-muted-foreground cursor-pointer hover:underline"
                            onClick={() => onRemoveReaction(reaction.emoji)}
                          >
                            {t("chat.clickToRemove")}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-xl">{reaction.emoji}</span>
                  </div>
                ))}
              </div>
            </TabsContent>

            {emojis.map((emoji) => (
              <TabsContent key={emoji} value={emoji} className="m-0 p-0">
                <div className="flex flex-col">
                  {groupedReactions[emoji].map((reaction) => (
                    <div
                      key={reaction.id}
                      className="flex items-center justify-between p-3 hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarImage
                            src={reaction.user.avatar || undefined}
                          />
                          <AvatarFallback>
                            {reaction.user.name[0]?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">
                            {reaction.user.name}
                          </span>
                          {reaction.userId === session?.user?.id && (
                            <span
                              className="text-xs text-muted-foreground cursor-pointer hover:underline"
                              onClick={() => onRemoveReaction(emoji)}
                            >
                              {t("chat.clickToRemove")}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-xl">{emoji}</span>
                    </div>
                  ))}
                </div>
              </TabsContent>
            ))}
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
