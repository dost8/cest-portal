import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { broadcastMessage } from "@/lib/supabase-server";
import { logger } from "@/lib/logger";
import { reactionSchema } from "@/lib/chat-security";

const ALLOWED_REACTIONS = new Set(["👍", "❤️", "😂", "😮", "😢", "😡"]);

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = reactionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid reaction request" },
        { status: 400 },
      );
    }

    const { messageId, emoji } = parsed.data;
    if (!ALLOWED_REACTIONS.has(emoji)) {
      return NextResponse.json(
        { error: "Unsupported reaction" },
        { status: 400 },
      );
    }

    // Toggle an existing reaction when present.
    const message = await prisma.message.findUnique({
      where: { id: messageId },
      select: { conversationId: true, deleted: true, deletedByUsers: true },
    });

    if (!message) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const participant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId: message.conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!participant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const deletedByUsers = JSON.parse(message.deletedByUsers || "[]");
    if (message.deleted || deletedByUsers.includes(session.user.id)) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const existingReaction = await prisma.messageReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId: session.user.id,
          emoji,
        },
      },
    });

    if (existingReaction) {
      // Toggle off (delete)
      await prisma.messageReaction.delete({
        where: { id: existingReaction.id },
      });

      await broadcastMessage(
        `chat:${message.conversationId}`,
        "reaction-updated",
        {
          messageId,
          userId: session.user.id,
          emoji,
          action: "removed",
        },
      );

      return NextResponse.json({ action: "removed", id: existingReaction.id });
    } else {
      // Toggle on (create)
      const reaction = await prisma.messageReaction.create({
        data: {
          messageId,
          userId: session.user.id,
          emoji,
        },
        include: {
          user: {
            select: {
              name: true,
            },
          },
        },
      });

      await broadcastMessage(
        `chat:${message.conversationId}`,
        "reaction-updated",
        {
          messageId,
          userId: session.user.id,
          emoji,
          action: "added",
          reaction: {
            ...reaction,
            user: { name: reaction.user.name },
          },
        },
      );

      return NextResponse.json({ action: "added", reaction });
    }
  } catch (error) {
    logger.error("Error toggling reaction:", error);
    return NextResponse.json(
      { error: "Failed to toggle reaction" },
      { status: 500 },
    );
  }
}
