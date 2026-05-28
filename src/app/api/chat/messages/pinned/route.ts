import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveChatAttachments } from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const conversationId = searchParams.get("conversationId");
    const rawLimit = Number.parseInt(searchParams.get("limit") || "25", 10);
    const limit = Number.isNaN(rawLimit)
      ? 25
      : Math.min(100, Math.max(1, rawLimit));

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

    const pinnedMessages = await prisma.message.findMany({
      where: {
        conversationId,
        isPinned: true,
        deleted: false, // Don't show deleted pinned messages? Usually yes.
      },
      orderBy: {
        createdAt: "desc",
      },
      take: limit,
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
        attachments: true,
      },
    });

    return NextResponse.json(
      await Promise.all(
        pinnedMessages.map(async (message) => ({
          ...message,
          sender: withAvatarUrl(message.sender),
          attachments: await resolveChatAttachments(message.attachments),
        })),
      ),
    );
  } catch (error) {
    logger.error("Error fetching pinned messages:", error);
    return NextResponse.json(
      { error: "Failed to fetch pinned messages" },
      { status: 500 },
    );
  }
}
