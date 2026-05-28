import { format } from "date-fns";
import {
  AlertCircle,
  Bot,
  Clock,
  Check,
  File,
  Forward,
  MoreHorizontal,
  Pencil,
  Pin,
  Reply,
  Smile,
  Trash2,
  Video,
  Phone,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";

import { ImageLightbox } from "./image-lightbox";
import { MessageContent } from "./message-content";
import { Message } from "./types";

interface MessageItemProps {
  message: Message;
  isMe: boolean;
  isGroup: boolean;
  theme: string;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message, type: "everyone" | "for_me") => void;
  onRetry: (message: Message) => void;
  onForward: (message: Message) => void;
  onPin: (message: Message) => void;
  onReact: (message: Message, emoji: string) => void;
  onViewReactions: (message: Message) => void;
  seenBy?: string[];
  isLast?: boolean;
}

const THEME_COLORS: Record<string, string> = {
  blue: "bg-primary text-primary-foreground",
  violet: "bg-violet-600 text-white",
  rose: "bg-rose-600 text-white",
  orange: "bg-orange-500 text-white",
  green: "bg-green-600 text-white",
  slate: "bg-slate-600 text-white",
};

const DISPLAY_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "😡"];

export function MessageItem({
  message,
  isMe,
  isGroup,
  theme,
  onReply,
  onEdit,
  onDelete,
  onRetry,
  onForward,
  onPin,
  onReact,
  onViewReactions,
  seenBy,
  isLast,
}: MessageItemProps) {
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);
  const isAiSender = message.sender.name.toLowerCase().includes("cest ai");
  const messageMenu = (
    <>
      {isMe ? (
        <>
          <DropdownMenuItem
            onClick={() => onDelete(message, "everyone")}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="mr-2 h-4 w-4" /> {t("chat.unsendForEveryone")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onDelete(message, "for_me")}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="mr-2 h-4 w-4" /> {t("chat.deleteForMe")}
          </DropdownMenuItem>
        </>
      ) : (
        <DropdownMenuItem
          onClick={() => onDelete(message, "for_me")}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" /> {t("chat.deleteForMe")}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => onReply(message)}>
        <Reply className="mr-2 h-4 w-4" /> {t("chat.reply")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onForward(message)}>
        <Forward className="mr-2 h-4 w-4" /> {t("chat.forward")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onPin(message)}>
        <Pin className="mr-2 h-4 w-4" />{" "}
        {message.isPinned ? t("chat.unpin") : t("chat.pin")}
      </DropdownMenuItem>
      {isMe && (
        <DropdownMenuItem onClick={() => onEdit(message)}>
          <Pencil className="mr-2 h-4 w-4" /> {t("common.edit")}
        </DropdownMenuItem>
      )}
    </>
  );

  if (message.deleted) {
    return (
      <div
        className={cn(
          "flex w-max max-w-[85%] px-3 py-2 text-sm italic text-muted-foreground border rounded-lg sm:max-w-[75%]",
          isMe ? "ml-auto" : "",
        )}
      >
        {t("chat.messageDeleted")}
      </div>
    );
  }

  // Group reactions
  const reactionCounts: Record<
    string,
    { count: number; hasReacted: boolean; users: string[] }
  > = {};
  message.reactions?.forEach((r) => {
    if (!reactionCounts[r.emoji]) {
      reactionCounts[r.emoji] = { count: 0, hasReacted: false, users: [] };
    }
    reactionCounts[r.emoji].count++;
    reactionCounts[r.emoji].users.push(r.user.name);
    // Parent should set hasReacted because message ownership is separate.
  });

  // Parse Jitsi/internal call links.
  // Regex matches:
  // 1. "Started a ... Join here: URL"
  // 2. "Started a ... Call Ended"
  const callMatch = message.content?.match(
    /(?:Started a (?:CEST )?(?:Video Chat|Audio Call|video call|audio call|group video call|group audio call)\.) (?:Join here: ((?:https:\/\/meet\.jit\.si\/|\/meet\/)[^\s]+)|(Call Ended))/i,
  );

  const isCallInvite = !!callMatch;
  const callUrl = callMatch ? callMatch[1] : null;
  // Consider call ended if:
  // 1. Explicit "Call Ended" text
  // 2. Message is older than 1 hour (auto-expiry for UI)
  const isExpired =
    new Date().getTime() - new Date(message.createdAt).getTime() >
    1000 * 60 * 60; // 1 hour
  const isCallEnded = callMatch
    ? callMatch[2] === "Call Ended" ||
      message.content?.includes("Call Ended") ||
      isExpired
    : false;
  const isVideoCall = message.content?.toLowerCase().includes("video");

  return (
    <div
      className="flex flex-col w-full group"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex flex-col w-full relative">
              {/* Sender Name for Group Chats or Bot */}
              {!isMe && (isGroup || isAiSender) && (
                <div className="text-[10px] font-bold text-primary/80 mb-1 flex items-center gap-1 ml-4">
                  {isAiSender && <Bot className="h-3 w-3" aria-hidden="true" />}
                  {message.sender.name}
                </div>
              )}

              {/* Reply Context */}
              {message.replyTo && (
                <div
                  className={cn(
                    "relative z-0 mb-[-20px] flex max-w-[85%] flex-col sm:max-w-[75%]",
                    isMe ? "ml-auto items-end" : "items-start",
                  )}
                >
                  <span className="text-xs text-muted-foreground flex items-center gap-1 mb-1">
                    <Reply className="h-3 w-3" />{" "}
                    {t("chat.repliedTo", {
                      sender: isMe ? t("chat.you") : message.sender.name,
                      target: message.replyTo.sender.name,
                    })}
                  </span>
                  <div
                    className={cn(
                      "text-xs px-4 py-3 pb-6 rounded-3xl w-fit max-w-full truncate cursor-pointer transition-colors bg-secondary/80 hover:bg-secondary text-secondary-foreground opacity-90 scale-90",
                      isMe
                        ? "rounded-br-3xl origin-bottom-right"
                        : "rounded-bl-3xl origin-bottom-left",
                    )}
                  >
                    {message.replyTo.content || t("chat.attachment")}
                  </div>
                </div>
              )}

              <div
                className={cn(
                  "relative z-10 flex w-max max-w-[85%] flex-col gap-1 px-3 py-2 text-sm shadow-sm transition-all duration-200 sm:max-w-[75%] sm:px-4",
                  isMe
                    ? `ml-auto rounded-3xl ${message.replyTo ? "rounded-tr-xl" : "rounded-br-none"} ${THEME_COLORS[theme] || THEME_COLORS.blue}`
                    : `bg-muted rounded-3xl ${message.replyTo ? "rounded-tl-xl" : "rounded-bl-none"}`,
                )}
              >
                {message.isPinned && (
                  <div className="absolute -top-2 left-2 bg-muted text-muted-foreground text-[10px] px-1 rounded-sm flex items-center gap-0.5 border shadow-sm z-10">
                    <Pin className="h-2 w-2" /> {t("chat.pinned")}
                  </div>
                )}

                {/* Attachments */}
                {message.attachments?.map((att) => (
                  <div key={att.id} className="mb-2">
                    {att.fileType.startsWith("image/") ? (
                      <ImageLightbox
                        src={att.fileUrl}
                        alt={att.fileName}
                        className="max-w-full rounded-md max-h-48 object-cover bg-background/20"
                      />
                    ) : (
                      <a
                        href={att.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 underline break-all"
                      >
                        <File className="h-4 w-4" />
                        {att.fileName}
                      </a>
                    )}
                  </div>
                ))}

                {/* Call Invite Card */}
                {isCallInvite && (
                  <div className="flex min-w-0 flex-col gap-2 sm:min-w-[200px]">
                    <div className="flex items-center gap-2 font-medium">
                      {isVideoCall ? (
                        <Video className="h-4 w-4" />
                      ) : (
                        <Phone className="h-4 w-4" />
                      )}
                      <span>
                        {isVideoCall
                          ? t("chat.cestVideoChat")
                          : t("chat.cestAudioCall")}
                      </span>
                    </div>
                    <p className="text-xs opacity-80 mb-1">
                      {isCallEnded
                        ? t("chat.callEndedAt", {
                            time: message.updatedAt
                              ? format(new Date(message.updatedAt), "h:mm a")
                              : "",
                          })
                        : t("chat.startedCall", { name: message.sender.name })}
                    </p>
                    <Button
                      size="sm"
                      variant={isMe ? "secondary" : "default"}
                      className={cn(
                        "w-full gap-2 transition-all",
                        isCallEnded &&
                          "opacity-50 cursor-not-allowed bg-muted text-muted-foreground hover:bg-muted hover:text-muted-foreground",
                      )}
                      onClick={() =>
                        !isCallEnded &&
                        callUrl &&
                        window.open(callUrl, "_blank")
                      }
                      disabled={isCallEnded}
                    >
                      {isCallEnded ? t("chat.callEnded") : t("chat.joinCall")}
                    </Button>
                  </div>
                )}

                {!isCallInvite && message.content && (
                  <MessageContent
                    content={message.content}
                    className={cn(
                      isMe &&
                        "text-white [&_strong]:bg-white/20 [&_strong]:text-white",
                    )}
                  />
                )}

                <div className="mt-1 flex justify-end sm:hidden">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-full bg-background/70 text-foreground shadow-sm"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align={isMe ? "end" : "start"}>
                      {messageMenu}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Action Buttons (Hidden until hover, visible when menu is open) */}
                <div
                  className={cn(
                    "absolute top-1/2 hidden -translate-y-1/2 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 has-[[data-state=open]]:opacity-100 sm:flex",
                    isMe
                      ? "right-full mr-2"
                      : "left-full ml-2 flex-row-reverse",
                  )}
                >
                  {/* Menu Trigger */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full bg-background shadow-sm border text-foreground"
                      >
                        <MoreHorizontal className="h-3 w-3 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align={isMe ? "end" : "start"}>
                      {messageMenu}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 rounded-full bg-background shadow-sm border text-foreground"
                    onClick={() => onReply(message)}
                    title={t("chat.reply")}
                  >
                    <Reply className="h-3 w-3 text-muted-foreground" />
                  </Button>

                  {/* Reaction Trigger */}
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full bg-background shadow-sm border text-foreground"
                      >
                        <Smile className="h-3 w-3 text-muted-foreground" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-auto p-1"
                      align={isMe ? "end" : "start"}
                    >
                      <div className="flex gap-1">
                        {DISPLAY_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => onReact(message, emoji)}
                            className="p-1.5 hover:bg-muted rounded text-lg leading-none transition-colors"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Reaction Display */}
                {Object.keys(reactionCounts).length > 0 && (
                  <div className="absolute -bottom-3 right-0 flex gap-1 z-10">
                    {Object.entries(reactionCounts).map(([emoji, info]) => (
                      <div
                        key={emoji}
                        className={cn(
                          "text-[10px] shadow-sm rounded-full px-1.5 py-0.5 flex items-center gap-0.5 cursor-pointer text-white",
                          // info.hasReacted ? "bg-primary" : "bg-zinc-700 hover:bg-zinc-600" // Simplified for now
                          "bg-zinc-700 hover:bg-zinc-600",
                        )}
                        title={info.users.join(", ")}
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewReactions(message);
                        }}
                      >
                        <span>{emoji}</span>
                        <span>{info.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TooltipTrigger>
          <TooltipContent
            side={isMe ? "right" : "left"}
            className="z-50 bg-popover text-popover-foreground shadow-md border px-2 py-1 text-[10px]"
          >
            {format(new Date(message.createdAt), "MMMM d, yyyy, h:mm a")}
            {message.updatedAt &&
              new Date(message.updatedAt).getTime() >
                new Date(message.createdAt).getTime() + 1000 && (
                <span className="ml-1 italic opacity-70">
                  ({t("chat.edited")})
                </span>
              )}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Status Indicators */}
      {(isMe || (seenBy && seenBy.length > 0) || message.status) && (
        <div
          className={cn(
            "flex items-center gap-1 mt-1 text-[10px] text-muted-foreground transition-all duration-200",
            isMe ? "justify-end mr-1" : "justify-start ml-1",
          )}
        >
          {message.status === "sending" && (
            <span className="flex items-center gap-1 italic opacity-70">
              <Clock className="h-3 w-3 animate-pulse" /> {t("chat.sending")}
            </span>
          )}
          {message.status === "error" && (
            <span
              className="flex items-center gap-1 text-destructive font-medium cursor-pointer hover:underline"
              title={t("chat.clickToRetry")}
              onClick={() => onRetry(message)}
            >
              <AlertCircle className="h-3 w-3" /> {t("chat.failed")}
            </span>
          )}
          {(!message.status || message.status === "sent") && (
            <>
              {seenBy && seenBy.length > 0 && (isLast || isHovered) && (
                <span className="font-medium animate-in fade-in duration-200">
                  {isGroup
                    ? t("chat.seenBy", { names: seenBy.join(", ") })
                    : t("chat.seen")}
                </span>
              )}
              {isMe && isLast && (!seenBy || seenBy.length === 0) && (
                <span className="flex items-center gap-1">
                  <Check className="h-3 w-3" /> {t("chat.delivered")}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
