import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { broadcastMessage } from "@/lib/supabase-server";
import { resolveChatAttachments } from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";
import {
  manageChatMessageSchema,
  normalizeChatContent,
} from "@/lib/chat-security";
import { deleteStoredFile } from "@/lib/supabase";

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = manageChatMessageSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid message update" },
        { status: 400 },
      );
    }

    const { messageId, isPinned } = parsed.data;
    const content =
      parsed.data.content === undefined
        ? undefined
        : normalizeChatContent(parsed.data.content);
    if (parsed.data.content !== undefined && !content) {
      return NextResponse.json(
        { error: "Message content cannot be empty" },
        { status: 400 },
      );
    }

    const message = await prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        senderId: true,
        conversationId: true,
      },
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

    // Only the sender can edit content; participants may pin.
    if (content !== undefined && message.senderId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Apply requested message changes.
    const dataToUpdate: any = {};
    if (content !== undefined) dataToUpdate.content = content;
    if (isPinned !== undefined) dataToUpdate.isPinned = isPinned;
    if (Object.keys(dataToUpdate).length === 0) {
      return NextResponse.json(
        { error: "No valid message fields to update" },
        { status: 400 },
      );
    }

    const updatedMessage = await prisma.message.update({
      where: { id: messageId },
      data: dataToUpdate,
      include: {
        sender: { select: { id: true, name: true, avatar: true } },
        attachments: true,
        reactions: { include: { user: { select: { name: true } } } },
        replyTo: { include: { sender: { select: { name: true } } } },
      },
    });

    const hydratedMessage = {
      ...updatedMessage,
      sender: withAvatarUrl(updatedMessage.sender),
      attachments: await resolveChatAttachments(updatedMessage.attachments),
    };

    // Broadcast update
    await broadcastMessage(
      `chat:${updatedMessage.conversationId}`,
      "message-updated",
      {
        messageId: updatedMessage.id,
        updates: {
          content: updatedMessage.content,
          isPinned: updatedMessage.isPinned,
          updatedAt: updatedMessage.updatedAt,
          attachments: hydratedMessage.attachments,
        },
      },
    );

    return NextResponse.json(hydratedMessage);
  } catch (error) {
    logger.error("Error updating message:", error);
    return NextResponse.json(
      { error: "Failed to update message" },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const messageId = searchParams.get("messageId");
    const type = searchParams.get("type") || "everyone"; // "everyone" or "for_me"

    if (
      !messageId ||
      messageId.length > 191 ||
      !["everyone", "for_me"].includes(type)
    ) {
      return NextResponse.json(
        { error: "Invalid delete request" },
        { status: 400 },
      );
    }

    const message = await prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        senderId: true,
        conversationId: true,
        deletedByUsers: true,
        attachments: {
          select: {
            fileUrl: true,
          },
        },
      },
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

    if (type === "for_me") {
      // Delete for me only (add to deletedByUsers)
      const currentDeletedBy = JSON.parse(message.deletedByUsers || "[]");
      if (!currentDeletedBy.includes(session.user.id)) {
        const newDeletedBy = [...currentDeletedBy, session.user.id];
        await prisma.message.update({
          where: { id: messageId },
          data: { deletedByUsers: JSON.stringify(newDeletedBy) },
        });
      }
      return NextResponse.json({ success: true });
    }

    // Default: Delete for everyone (only sender can do this)
    if (message.senderId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Soft delete
    await Promise.all(
      message.attachments.map((attachment) =>
        deleteStoredFile(attachment.fileUrl),
      ),
    );
    await prisma.message.update({
      where: { id: messageId },
      data: { deleted: true, content: null, attachments: { deleteMany: {} } },
    });

    // Broadcast delete
    await broadcastMessage(
      `chat:${message.conversationId}`,
      "message-deleted",
      {
        messageId: message.id,
      },
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting message:", error);
    return NextResponse.json(
      { error: "Failed to delete message" },
      { status: 500 },
    );
  }
}
