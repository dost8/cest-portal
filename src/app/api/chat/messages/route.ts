import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateAIResponse } from "@/lib/ai-service";
import { broadcastMessage } from "@/lib/supabase-server";
import { resolveChatAttachments } from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";
import type { User } from "@/lib/types";
import { withAvatarUrl } from "@/lib/avatar-url";
import {
  assertAllowedChatAttachmentType,
  assertOwnedChatAttachment,
  normalizeChatContent,
  sendChatMessageSchema,
} from "@/lib/chat-security";

const AI_BOT_EMAIL = "cest-ai@monitoring-portal.local";
const LEGACY_AI_BOT_EMAIL = "ai-bot@cest.ph";
const AI_BOT_PROFILE = {
  name: "CEST AI Assistant",
  avatar:
    "https://api.dicebear.com/7.x/bottts/svg?seed=CEST-AI&backgroundColor=e0f2fe,dbeafe",
  bio: "Official AI assistant for Monitoring Portal summaries, reports, and workflow guidance.",
  position: "Monitoring Portal AI Assistant",
};

function containsAiMention(content: string) {
  return /(^|[\s*_~`])@(ai|cestbot|cest\s+ai|cest-ai)(?=\s|[,.!?;:*\)]|$)/i.test(
    content,
  );
}

async function getOrCreateAiUser() {
  const aiUser = await prisma.user.findUnique({
    where: { email: AI_BOT_EMAIL },
  });

  if (aiUser) {
    return prisma.user.update({
      where: { id: aiUser.id },
      data: {
        ...AI_BOT_PROFILE,
        active: true,
      },
    });
  }

  const legacyAiUser = await prisma.user.findUnique({
    where: { email: LEGACY_AI_BOT_EMAIL },
  });

  if (legacyAiUser) {
    return prisma.user.update({
      where: { id: legacyAiUser.id },
      data: {
        email: AI_BOT_EMAIL,
        ...AI_BOT_PROFILE,
        active: true,
      },
    });
  }

  try {
    return await prisma.user.create({
      data: {
        email: AI_BOT_EMAIL,
        password: "$2b$10$PlaceHolderHashForAiBotUserOnly................",
        role: "DATA_MANAGER",
        active: true,
        ...AI_BOT_PROFILE,
      },
    });
  } catch (error) {
    logger.error("Failed to create AI user:", error);
    return null;
  }
}

async function processAiMention(
  conversationId: string,
  content: string,
  messageId: string,
  conversationType: string,
  viewer: User,
) {
  try {
    const aiUser = await getOrCreateAiUser();

    if (!aiUser) {
      return;
    }

    if (conversationType === "GROUP") {
      const isAiParticipant = await prisma.conversationParticipant.findUnique({
        where: {
          conversationId_userId: {
            conversationId,
            userId: aiUser.id,
          },
        },
      });

      if (!isAiParticipant) {
        await prisma.conversationParticipant.create({
          data: { conversationId, userId: aiUser.id },
        });
      }
    }

    const aiResponseText = await generateAIResponse(
      content,
      [],
      undefined,
      viewer,
    );

    const aiMessage = await prisma.message.create({
      data: {
        conversationId,
        senderId: aiUser.id,
        content: aiResponseText,
        replyToId: messageId,
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
        attachments: true,
        reactions: true,
        replyTo: {
          include: {
            sender: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    const hydratedAiMessage = {
      ...aiMessage,
      sender: withAvatarUrl(aiMessage.sender),
      attachments: await resolveChatAttachments(aiMessage.attachments),
    };

    await broadcastMessage(
      `chat:${conversationId}`,
      "new-message",
      hydratedAiMessage,
    );
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });
  } catch (aiError) {
    logger.error("Error in AI bot processing:", aiError);
  }
}

// GET: Fetch messages for a conversation
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const conversationId = searchParams.get("conversationId");
    const cursor = searchParams.get("cursor"); // For pagination
    const rawSearch = searchParams.get("search");
    const search = rawSearch && rawSearch.length <= 120 ? rawSearch : null;
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const senderId = searchParams.get("senderId");
    const after = searchParams.get("after");

    if (!conversationId) {
      return NextResponse.json(
        { error: "Conversation ID is required" },
        { status: 400 },
      );
    }

    // Verify participant
    const isParticipant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!isParticipant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10);
    const limit = Number.isNaN(rawLimit)
      ? 50
      : Math.min(100, Math.max(1, rawLimit));

    const where: any = {
      conversationId,
      // deleted: false, // Include deleted messages so UI can show "Message deleted"
      deletedByUsers: {
        not: {
          contains: `"${session.user.id}"`,
        },
      },
    };

    if (search) {
      where.content = { contains: search, mode: "insensitive" };
    }

    if (senderId) {
      where.senderId = senderId;
    }

    const createdAtFilter: Record<string, Date> = {};
    if (startDate) createdAtFilter.gte = new Date(startDate);
    if (endDate) createdAtFilter.lte = new Date(endDate);
    if (after) {
      createdAtFilter.gt = new Date(after);
    }
    if (Object.keys(createdAtFilter).length > 0) {
      where.createdAt = createdAtFilter;
    }

    const messages = await prisma.message.findMany({
      where,
      take: limit + 1,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: [
        { createdAt: "desc" }, // Fetch newest first
        { id: "desc" },
      ],
      select: {
        id: true,
        content: true,
        createdAt: true,
        updatedAt: true,
        senderId: true,
        deleted: true,
        isPinned: true,
        sender: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
        attachments: {
          select: {
            id: true,
            fileUrl: true,
            fileName: true,
            fileType: true,
            fileSize: true,
          },
        },
        reactions: {
          select: {
            id: true,
            emoji: true,
            userId: true,
            user: {
              select: {
                name: true,
              },
            },
          },
        },
        replyTo: {
          select: {
            id: true,
            content: true,
            sender: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    const hasMore = messages.length > limit;
    const pageMessages = hasMore ? messages.slice(0, limit) : messages;
    const nextCursor = hasMore
      ? pageMessages[pageMessages.length - 1]?.id
      : undefined;
    const hydratedMessages = await Promise.all(
      [...pageMessages].reverse().map(async (message) => ({
        ...message,
        sender: withAvatarUrl(message.sender),
        attachments: await resolveChatAttachments(message.attachments),
      })),
    );

    return NextResponse.json({
      messages: hydratedMessages, // Return in chronological order
      nextCursor,
    });
  } catch (error) {
    logger.error("Error fetching messages:", error);
    return NextResponse.json(
      { error: "Failed to fetch messages" },
      { status: 500 },
    );
  }
}

// POST: Send a message
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = sendChatMessageSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid message request" },
        { status: 400 },
      );
    }

    const conversationId = parsed.data.conversationId;
    const content = normalizeChatContent(parsed.data.content);
    const attachments = parsed.data.attachments ?? [];
    const replyToId = parsed.data.replyToId || undefined;

    if (!content && attachments.length === 0) {
      return NextResponse.json(
        { error: "Conversation ID and content/attachments are required" },
        { status: 400 },
      );
    }

    const invalidAttachment = attachments.find(
      (attachment) =>
        !assertOwnedChatAttachment(session.user.id, attachment.fileUrl) ||
        !assertAllowedChatAttachmentType(attachment.fileType),
    );

    if (invalidAttachment) {
      return NextResponse.json(
        { error: "Invalid attachment reference" },
        { status: 400 },
      );
    }

    // Verify participant
    const isParticipant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
      include: { conversation: { include: { participants: true } } },
    });

    if (!isParticipant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (replyToId) {
      const replyTo = await prisma.message.findFirst({
        where: {
          id: replyToId,
          conversationId,
          deleted: false,
          deletedByUsers: {
            not: {
              contains: `"${session.user.id}"`,
            },
          },
        },
        select: { id: true },
      });

      if (!replyTo) {
        return NextResponse.json(
          { error: "Reply target is not available" },
          { status: 400 },
        );
      }
    }

    // Check Blocking (Direct Messages)
    if (isParticipant.conversation.type === "DIRECT") {
      const otherParticipant = isParticipant.conversation.participants.find(
        (p) => p.userId !== session.user.id,
      );
      if (otherParticipant) {
        // Hide users I blocked.
        const iBlocked = await prisma.blockedUser.findFirst({
          where: {
            blockerId: session.user.id,
            blockedId: otherParticipant.userId,
          },
        });
        if (iBlocked)
          return NextResponse.json(
            { error: "You have blocked this user." },
            { status: 403 },
          );

        // Hide users who blocked me.
        const theyBlocked = await prisma.blockedUser.findFirst({
          where: {
            blockerId: otherParticipant.userId,
            blockedId: session.user.id,
          },
        });
        if (theyBlocked)
          return NextResponse.json(
            { error: "Message not delivered." },
            { status: 403 },
          );
      }
    }

    const message = await prisma.$transaction(async (tx) => {
      // Create message
      const msg = await tx.message.create({
        data: {
          conversationId,
          senderId: session.user.id,
          content,
          replyToId,
          ...(attachments.length > 0
            ? {
                attachments: {
                  create: attachments.map((att) => ({
                    fileUrl: att.fileUrl,
                    fileName: att.fileName,
                    fileType: att.fileType,
                    fileSize: att.fileSize,
                  })),
                },
              }
            : {}),
        },
        include: {
          sender: {
            select: {
              id: true,
              name: true,
              avatar: true,
            },
          },
          attachments: true,
          reactions: true,
          replyTo: {
            include: {
              sender: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });

      // Update conversation lastMessageAt
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      });

      // Un-archive and un-delete for all participants so they see the new message
      await (tx.conversationParticipant as any).updateMany({
        where: { conversationId },
        data: { archived: false, deleted: false },
      });

      return msg;
    });

    const hydratedMessage = {
      ...message,
      sender: withAvatarUrl(message.sender),
      attachments: await resolveChatAttachments(message.attachments),
    };

    // --- Broadcast Realtime Event ---
    try {
      await broadcastMessage(
        `chat:${conversationId}`,
        "new-message",
        hydratedMessage,
      );
    } catch (e) {
      logger.error("Error broadcasting message:", e);
    }

    // --- AI BOT INTEGRATION ---
    // Run this in the background so user sends don't wait on model latency.
    if (content && containsAiMention(content)) {
      void processAiMention(
        conversationId,
        content,
        message.id,
        isParticipant.conversation.type,
        session.user as any,
      );
    }

    return NextResponse.json(hydratedMessage);
  } catch (error) {
    logger.error("Error sending message:", error);
    return NextResponse.json(
      { error: "Failed to send message" },
      { status: 500 },
    );
  }
}
