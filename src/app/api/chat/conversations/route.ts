import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";
import {
  createConversationSchema,
  MAX_CHAT_GROUP_PARTICIPANTS,
  normalizeConversationParticipants,
} from "@/lib/chat-security";

function withConversationAvatarUrls(conversation: any) {
  return {
    ...conversation,
    participants: conversation.participants?.map((participant: any) => ({
      ...participant,
      user: participant.user
        ? withAvatarUrl(participant.user)
        : participant.user,
    })),
  };
}

// GET: Fetch conversations for the current user
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const limitParam = Number.parseInt(searchParams.get("limit") || "50", 10);
    const limit = Number.isNaN(limitParam)
      ? 50
      : Math.min(100, Math.max(10, limitParam));

    const conversations = await (prisma.conversation as any).findMany({
      where: {
        participants: {
          some: {
            userId: session.user.id,
            deleted: false,
          },
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatar: true,
                email: true,
                role: true,
                lastActiveAt: true,
              },
            },
          },
        },
        messages: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
          include: {
            sender: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        lastMessageAt: "desc",
      },
      take: limit,
    });

    const conversationIds = conversations.map(
      (conversation: any) => conversation.id,
    );
    const hiddenForUserPattern = `%\"${session.user.id}\"%`;
    const unreadRows =
      conversationIds.length > 0
        ? await prisma.$queryRaw<
            Array<{ conversationId: string; unreadCount: bigint | number }>
          >(Prisma.sql`
        SELECT
          cp."conversationId" AS "conversationId",
          COUNT(m.id)::bigint AS "unreadCount"
        FROM "ConversationParticipant" cp
        LEFT JOIN "Message" m
          ON m."conversationId" = cp."conversationId"
         AND m."senderId" <> cp."userId"
         AND m."deleted" = false
         AND m."createdAt" > COALESCE(cp."lastReadAt", to_timestamp(0))
         AND m."deletedByUsers" NOT LIKE ${hiddenForUserPattern}
        WHERE cp."userId" = ${session.user.id}
          AND cp."deleted" = false
          AND cp."conversationId" IN (${Prisma.join(conversationIds)})
        GROUP BY cp."conversationId"
      `)
        : [];

    const unreadByConversation = new Map(
      unreadRows.map((row) => [
        row.conversationId,
        Number(row.unreadCount || 0),
      ]),
    );

    const conversationsWithUnread = conversations.map((conv: any) => {
      const participant = conv.participants.find(
        (p: any) => p.userId === session.user.id,
      );
      return withConversationAvatarUrls({
        ...conv,
        unreadCount: unreadByConversation.get(conv.id) ?? 0,
        muted: participant?.muted || false,
        archived: participant?.archived || false,
      });
    });

    return NextResponse.json(conversationsWithUnread);
  } catch (error) {
    logger.error("Error fetching conversations:", error);
    return NextResponse.json(
      { error: "Failed to fetch conversations" },
      { status: 500 },
    );
  }
}

// POST: Create or retrieve a conversation
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = createConversationSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid conversation request" },
        { status: 400 },
      );
    }

    const { type, name } = parsed.data;
    const otherParticipantIds = normalizeConversationParticipants(
      session.user.id,
      parsed.data.participantIds,
    );

    if (type === "DIRECT" && otherParticipantIds.length !== 1) {
      return NextResponse.json(
        { error: "Direct chats require exactly one other participant" },
        { status: 400 },
      );
    }

    if (
      type === "GROUP" &&
      (otherParticipantIds.length < 1 ||
        otherParticipantIds.length > MAX_CHAT_GROUP_PARTICIPANTS - 1)
    ) {
      return NextResponse.json(
        { error: "Invalid group participant count" },
        { status: 400 },
      );
    }

    const validParticipants = await prisma.user.findMany({
      where: {
        id: { in: otherParticipantIds },
        active: true,
        deleted: false,
      },
      select: { id: true },
    });

    if (validParticipants.length !== otherParticipantIds.length) {
      return NextResponse.json(
        { error: "One or more participants are not available" },
        { status: 400 },
      );
    }

    // Add current user to participants if not included
    const allParticipants = [...otherParticipantIds, session.user.id];

    if (type === "DIRECT" && allParticipants.length === 2) {
      // Reuse an existing direct conversation.
      const existingConversations = await prisma.conversation.findMany({
        where: {
          type: "DIRECT",
          AND: allParticipants.map((userId) => ({
            participants: {
              some: { userId },
            },
          })),
        },
        include: {
          participants: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  avatar: true,
                  email: true,
                },
              },
            },
          },
        },
      });

      const existingConversation = existingConversations.find(
        (conversation) =>
          conversation.participants.length === allParticipants.length,
      );

      if (existingConversation) {
        // If the conversation exists but was deleted by the user, restore it
        const myParticipant = existingConversation.participants.find(
          (p) => p.userId === session.user.id,
        );
        if (myParticipant && (myParticipant as any).deleted) {
          await (prisma.conversationParticipant as any).update({
            where: {
              conversationId_userId: {
                conversationId: existingConversation.id,
                userId: session.user.id,
              },
            },
            data: { deleted: false, archived: false },
          });
          // Update local object to reflect change
          (myParticipant as any).deleted = false;
          (myParticipant as any).archived = false;
        }
        return NextResponse.json(
          withConversationAvatarUrls(existingConversation),
        );
      }
    }

    // Create new conversation
    const conversation = await prisma.conversation.create({
      data: {
        type,
        name: type === "GROUP" ? name : undefined,
        participants: {
          create: allParticipants.map((userId) => ({
            userId,
          })),
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatar: true,
                email: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json(withConversationAvatarUrls(conversation));
  } catch (error) {
    logger.error("Error creating conversation:", error);
    return NextResponse.json(
      { error: "Failed to create conversation" },
      { status: 500 },
    );
  }
}
