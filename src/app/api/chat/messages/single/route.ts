import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { resolveChatAttachments } from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return new NextResponse("Message ID required", { status: 400 });
    }

    const message = await prisma.message.findUnique({
      where: { id },
      select: {
        id: true,
        conversationId: true,
        content: true,
        createdAt: true,
        updatedAt: true,
        senderId: true,
        deleted: true,
        deletedByUsers: true,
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

    if (!message) {
      return new NextResponse("Message not found", { status: 404 });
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
      return new NextResponse("Forbidden", { status: 403 });
    }

    const deletedByUsers = JSON.parse(message.deletedByUsers || "[]");
    if (deletedByUsers.includes(session.user.id)) {
      return new NextResponse("Not found", { status: 404 });
    }

    const { deletedByUsers: _deletedByUsers, ...safeMessage } = message;
    return NextResponse.json({
      ...safeMessage,
      sender: withAvatarUrl(safeMessage.sender),
      attachments: await resolveChatAttachments(safeMessage.attachments),
    });
  } catch (error) {
    logger.error("[MESSAGE_GET]", error);
    return new NextResponse("Internal Error", { status: 500 });
  }
}
