import {
  Bot,
  File as FileIcon,
  Loader2,
  Mic,
  Paperclip,
  Pencil,
  Reply,
  Send,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Message } from "./types";
import { useChatStore } from "@/stores/use-chat-store";
import { useToast } from "@/hooks/use-toast";
import { supabaseClient } from "@/lib/supabase-client";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

interface ChatInputProps {
  onSend: (content: string, files: File[], audioBlob: Blob | null) => void;
  isSending: boolean;

  // Context
  replyTo: Message | null;
  editingMessage: Message | null;
  onCancelContext: () => void;

  // External control
  droppedFiles?: File[];
  onClearDroppedFiles?: () => void;

  conversationId: string;
  readReceiptsEnabled?: boolean;
}

export function ChatInput({
  onSend,
  isSending,
  replyTo,
  editingMessage,
  onCancelContext,
  droppedFiles = [],
  onClearDroppedFiles,
  conversationId,
  readReceiptsEnabled = true,
}: ChatInputProps) {
  const { data: session } = useSession();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  // Voice State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingChannelRef = useRef<ReturnType<
    typeof supabaseClient.channel
  > | null>(null);
  const lastTypingSentAtRef = useRef(0);

  const { drafts, setDraft } = useChatStore();
  const { toast } = useToast();
  const { t } = useTranslation();
  const draftKey = editingMessage
    ? `edit:${editingMessage.id}`
    : conversationId;
  const input = drafts[draftKey] ?? (editingMessage?.content || "");
  const allSelectedFiles = useMemo(
    () => [...selectedFiles, ...droppedFiles],
    [droppedFiles, selectedFiles],
  );

  useEffect(() => {
    if (!session?.user?.id) return;

    const channel = supabaseClient.channel(`chat:${conversationId}`);
    typingChannelRef.current = channel;
    channel.subscribe();

    return () => {
      typingChannelRef.current = null;
      supabaseClient.removeChannel(channel);
    };
  }, [conversationId, session?.user?.id]);

  const broadcastTyping = () => {
    if (!typingChannelRef.current || !session?.user?.id || !session.user.name)
      return;

    const now = Date.now();
    if (now - lastTypingSentAtRef.current < 1200) return;
    lastTypingSentAtRef.current = now;

    typingChannelRef.current
      .send({
        type: "broadcast",
        event: "typing",
        payload: {
          conversationId,
          userId: session.user.id,
          name: session.user.name,
        },
      })
      .catch(logger.error);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    setDraft(draftKey, newValue);

    // Mark as read when typing
    // We can debounce this or just do it once on focus, but input change implies activity
    // To avoid spamming, we can rely on onFocus or just do nothing as "open chat" is enough.
    // However, user requested: "click the type a message the message will be read"
    if (newValue.trim()) {
      broadcastTyping();
    }
  };

  const handleFocus = () => {
    // Focus should mark the open chat as read.
    if (readReceiptsEnabled) {
      fetch("/api/chat/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId }),
      }).catch(logger.error);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const insertAiMention = () => {
    const mention = "@CEST AI ";
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? input.length;
    const end = textarea?.selectionEnd ?? input.length;
    const needsLeadingSpace = start > 0 && !/\s$/.test(input.slice(0, start));
    const nextMention = `${needsLeadingSpace ? " " : ""}${mention}`;
    const nextValue = `${input.slice(0, start)}${nextMention}${input.slice(end)}`;
    const nextCursor = start + nextMention.length;

    setDraft(draftKey, nextValue);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleSend = () => {
    if (isRecording) return;

    const trimmedInput = input.trim();
    if (!trimmedInput && allSelectedFiles.length === 0 && !audioBlob) return;

    onSend(trimmedInput, allSelectedFiles, audioBlob);

    // Clear state
    setDraft(draftKey, "");
    setSelectedFiles([]);
    onClearDroppedFiles?.();
    setAudioBlob(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (index: number) => {
    if (index < selectedFiles.length) {
      setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
      return;
    }

    onClearDroppedFiles?.();
  };

  // --- Voice Logic ---
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        stream.getTracks().forEach((track) => track.stop());
      };

      recorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      logger.error("Microphone access denied", err);
      toast({
        title: t("chat.microphoneUnavailable"),
        description: t("chat.microphoneUnavailableDescription"),
        variant: "destructive",
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setAudioBlob(null);
      chunksRef.current = [];
      if (timerRef.current) clearInterval(timerRef.current);
    } else {
      setAudioBlob(null);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="border-t bg-background p-2 sm:p-4">
      {/* Context: Reply or Edit */}
      {(replyTo || editingMessage) && (
        <div className="flex items-center justify-between bg-muted/50 p-2 rounded-t-md text-sm border-b mb-2 animate-in slide-in-from-bottom-2">
          <div className="flex items-center gap-2 border-l-2 border-primary pl-2">
            {editingMessage ? (
              <>
                <Pencil className="h-4 w-4 text-primary" />
                <span className="font-semibold">
                  {t("chat.editingMessage")}
                </span>
              </>
            ) : (
              <>
                <Reply className="h-4 w-4 text-primary" />
                <span>
                  {t("chat.replyingTo")}{" "}
                  <span className="font-semibold">{replyTo?.sender.name}</span>
                </span>
              </>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              onCancelContext();
              setDraft(draftKey, "");
            }}
            className="h-6 w-6"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* File Previews */}
      {allSelectedFiles.length > 0 && (
        <TooltipProvider delayDuration={200}>
          <div className="mb-2 flex flex-wrap gap-2 p-1 animate-in fade-in sm:p-2">
            {allSelectedFiles.map((file, i) => (
              <div
                key={i}
                className="relative group flex min-w-0 max-w-full flex-1 items-center gap-2 rounded-md border bg-muted p-2 sm:min-w-[180px] sm:max-w-[220px] sm:flex-none"
              >
                <div className="bg-background p-1 rounded">
                  {file.type.startsWith("image/") ? (
                    <img
                      src={URL.createObjectURL(file)}
                      alt={t("chat.preview")}
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : (
                    <FileIcon className="h-8 w-8 text-primary" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <p className="truncate text-xs font-medium">
                        {file.name}
                      </p>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs break-all sm:max-w-sm">
                      {file.name}
                    </TooltipContent>
                  </Tooltip>
                  <p className="text-[10px] text-muted-foreground">
                    {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <button
                  onClick={() => removeFile(i)}
                  className="absolute -top-1 -right-1 bg-destructive text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </TooltipProvider>
      )}

      {/* Audio Recording UI */}
      {isRecording ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/20 bg-destructive/10 p-2 animate-in fade-in sm:gap-4">
          <div className="flex items-center gap-2 text-destructive font-mono font-medium">
            <div className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
            {formatTime(recordingTime)}
          </div>
          <div className="flex-1 h-8 bg-background/50 rounded flex items-center px-2">
            <div className="w-full h-1 bg-destructive/20 rounded-full overflow-hidden">
              <div className="h-full bg-destructive animate-[pulse_1s_ease-in-out_infinite] w-full origin-left scale-x-50" />
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={cancelRecording}
            className="text-muted-foreground hover:text-destructive"
          >
            {t("common.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={stopRecording}
            className="bg-destructive hover:bg-destructive/90 text-white gap-2"
          >
            <Square className="h-4 w-4 fill-current" /> {t("chat.stop")}
          </Button>
        </div>
      ) : audioBlob ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted p-2 animate-in fade-in">
          <audio
            src={URL.createObjectURL(audioBlob)}
            controls
            className="h-8 w-full max-w-[14rem] sm:w-64"
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setAudioBlob(null)}
            className="h-8 w-8 text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button size="sm" onClick={handleSend}>
            {t("chat.sendVoice")}
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 items-end gap-1.5 sm:gap-2">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            multiple
            onChange={handleFileSelect}
          />
          <Button
            variant="outline"
            size="icon"
            onClick={insertAiMention}
            disabled={!!editingMessage || isSending}
            aria-label={t("chat.mentionCestAi")}
            className="h-9 w-9 shrink-0 mb-0.5"
          >
            <Bot className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            title={t("chat.attachFile")}
            disabled={!!editingMessage}
            className="h-9 w-9 shrink-0 mb-0.5"
          >
            <Paperclip className="h-4 w-4" />
          </Button>

          <div className="relative min-h-[40px] min-w-0 flex-1">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onFocus={handleFocus}
              placeholder={
                editingMessage
                  ? t("chat.editMessagePlaceholder")
                  : t("chat.typeMessagePlaceholder")
              }
              disabled={isSending}
              autoFocus={!!editingMessage}
              className="min-h-[40px] max-h-[200px] resize-none"
              rows={1}
            />
          </div>

          {input.trim() || allSelectedFiles.length > 0 ? (
            <Button
              onClick={handleSend}
              disabled={isSending}
              className="h-9 w-9 shrink-0 mb-0.5"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={startRecording}
              className="h-9 w-9 shrink-0 mb-0.5 hover:bg-primary/10 hover:text-primary transition-colors"
              title={t("chat.recordVoiceMessage")}
            >
              <Mic className="h-5 w-5" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
