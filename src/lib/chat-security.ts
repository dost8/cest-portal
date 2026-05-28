import { z } from "zod";
import { parseChatAttachmentRef } from "@/lib/chat-attachments";

export const MAX_CHAT_MESSAGE_CHARS = 5000;
export const MAX_CHAT_ATTACHMENTS = 10;
export const MAX_CHAT_ATTACHMENT_SIZE = 10 * 1024 * 1024;
export const MAX_CHAT_GROUP_PARTICIPANTS = 50;

const CHAT_ATTACHMENT_BUCKET = "chat-uploads";
const CHAT_ATTACHMENT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "audio/webm",
  "audio/mpeg",
  "audio/mp4",
  "audio/ogg",
  "video/mp4",
  "video/webm",
]);

const idSchema = z.string().trim().min(1).max(191);

const chatAttachmentSchema = z
  .object({
    fileUrl: z.string().trim().min(1).max(2048),
    fileName: z.string().trim().min(1).max(180),
    fileType: z.string().trim().min(1).max(120),
    fileSize: z.coerce.number().int().min(1).max(MAX_CHAT_ATTACHMENT_SIZE),
  })
  .strict();

export const createConversationSchema = z
  .object({
    participantIds: z.array(idSchema).min(1).max(MAX_CHAT_GROUP_PARTICIPANTS),
    type: z.enum(["DIRECT", "GROUP"]).default("DIRECT"),
    name: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const sendChatMessageSchema = z
  .object({
    conversationId: idSchema,
    content: z.string().max(MAX_CHAT_MESSAGE_CHARS).optional().nullable(),
    attachments: z
      .array(chatAttachmentSchema)
      .max(MAX_CHAT_ATTACHMENTS)
      .optional(),
    replyToId: idSchema.optional().nullable(),
  })
  .strict();

export const manageChatMessageSchema = z
  .object({
    messageId: idSchema,
    content: z.string().max(MAX_CHAT_MESSAGE_CHARS).optional().nullable(),
    isPinned: z.boolean().optional(),
  })
  .strict();

export const readReceiptSchema = z
  .object({
    conversationId: idSchema,
    broadcastReadReceipt: z.boolean().optional().default(true),
  })
  .strict();

export const blockUserSchema = z
  .object({
    targetUserId: idSchema,
    action: z.enum(["block", "unblock"]),
  })
  .strict();

export const reactionSchema = z
  .object({
    messageId: idSchema,
    emoji: z.string().trim().min(1).max(16),
  })
  .strict();

export const conversationUpdateSchema = z
  .object({
    action: z
      .enum([
        "mute",
        "unmute",
        "archive",
        "unarchive",
        "delete",
        "leave",
        "mark_unread",
      ])
      .optional(),
    theme: z.string().trim().min(1).max(64).optional(),
    emoji: z.string().trim().min(1).max(16).optional(),
    name: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const participantAddSchema = z
  .object({
    email: z.string().trim().email().max(254),
  })
  .strict();

export const participantNicknameSchema = z
  .object({
    targetUserId: idSchema.optional(),
    nickname: z.string().trim().max(80).optional().nullable(),
  })
  .strict();

export function normalizeConversationParticipants(
  currentUserId: string,
  participantIds: string[],
) {
  return Array.from(
    new Set(participantIds.map((id) => id.trim()).filter(Boolean)),
  ).filter((id) => id !== currentUserId);
}

export function normalizeChatContent(content: string | null | undefined) {
  if (typeof content !== "string") return null;
  const normalized = content.replace(/\u0000/g, "").trim();
  return normalized.length > 0 ? normalized : null;
}

export function assertOwnedChatAttachment(userId: string, fileUrl: string) {
  const parsed = parseChatAttachmentRef(fileUrl);
  if (!parsed) return false;

  return (
    parsed.bucket === CHAT_ATTACHMENT_BUCKET &&
    parsed.filePath.startsWith(`chat-attachments/${userId}/`)
  );
}

export function assertAllowedChatAttachmentType(fileType: string) {
  return CHAT_ATTACHMENT_MIME_TYPES.has(fileType);
}
