import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { roomId } = await req.json();

    if (!roomId) {
      return NextResponse.json(
        { error: "Room ID is required" },
        { status: 400 },
      );
    }

    // Find the message containing this room ID
    // We search for messages that look like "Started a ... Join here: .../meet/roomId..."
    // We assume the roomId is unique enough.
    const message = await prisma.message.findFirst({
      where: {
        content: {
          contains: `/meet/${roomId}`,
        },
        senderId: session.user.id, // Only the sender (initiator) can end it for now
        NOT: {
          content: {
            contains: "Call Ended",
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!message) {
      return NextResponse.json(
        { error: "Active call message not found or permission denied" },
        { status: 404 },
      );
    }

    // Update the message content
    // We replace the link with "Call Ended" text or similar
    // Original: "Started a video call. Join here: /meet/abc-123..."
    // New: "Started a video call. Call Ended"

    // We replace the "Join here: URL" part with "Call Ended"
    const newContent = message.content?.replace(
      /Join here: (?:https?:\/\/[^\s]+|\/meet\/[^\s]+)/,
      "Call Ended",
    );

    await prisma.message.update({
      where: { id: message.id },
      data: {
        content: newContent,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error ending call:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
