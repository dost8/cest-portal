import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { broadcastMessage } from "@/lib/supabase-server";
import { logger } from "@/lib/logger";
import { readReceiptSchema } from "@/lib/chat-security";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = readReceiptSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid read receipt request" },
        { status: 400 },
      );
    }

    const { conversationId, broadcastReadReceipt } = parsed.data;
    const now = new Date();

    const participant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
      select: { userId: true },
    });

    if (!participant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Update lastReadAt
    await prisma.conversationParticipant.update({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
      data: {
        lastReadAt: now,
      },
    });

    if (broadcastReadReceipt) {
      await broadcastMessage(`chat:${conversationId}`, "read-receipt", {
        conversationId,
        userId: session.user.id,
        lastReadAt: now.toISOString(),
      });
    }

    return NextResponse.json({ success: true, lastReadAt: now });
  } catch (error) {
    logger.error("Error marking as read:", error);
    return NextResponse.json(
      { error: "Failed to mark as read" },
      { status: 500 },
    );
  }
}
