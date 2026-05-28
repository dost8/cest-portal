import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { conversationUpdateSchema } from "@/lib/chat-security";

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ conversationId: string }> },
) {
  const params = await props.params;
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { conversationId } = params;
    const parsed = conversationUpdateSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid conversation update" },
        { status: 400 },
      );
    }

    const { action, theme, emoji, name } = parsed.data;

    if (!action && !theme && !emoji && !name) {
      return NextResponse.json(
        { error: "Action or update data is required" },
        { status: 400 },
      );
    }

    // Handle Conversation Updates (Theme, Emoji, Name)
    if (theme || emoji || name) {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: true },
      });

      if (!conversation)
        return NextResponse.json({ error: "Not found" }, { status: 404 });

      // Verify participant
      const isParticipant = conversation.participants.some(
        (p) => p.userId === session.user.id,
      );
      if (!isParticipant)
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });

      const updateData: any = {};
      if (theme) updateData.theme = theme;
      if (emoji) updateData.customEmoji = emoji;
      if (name && conversation.type === "GROUP") updateData.name = name;

      if (Object.keys(updateData).length === 0) {
        return NextResponse.json(
          { error: "No valid conversation fields to update" },
          { status: 400 },
        );
      }

      const updatedConv = await prisma.conversation.update({
        where: { id: conversationId },
        data: updateData,
      });

      return NextResponse.json(updatedConv);
    }

    // Update participant status (Mute, Archive, etc.)
    if (action) {
      const updateData: any = {};
      if (action === "mute") updateData.muted = true;
      if (action === "unmute") updateData.muted = false;
      if (action === "archive") updateData.archived = true;
      if (action === "unarchive") updateData.archived = false;
      if (action === "delete") {
        // Soft delete for user (hide)
        updateData.deleted = true;
        updateData.archived = false;
      }
      if (action === "leave") {
        updateData.deleted = true;
        updateData.archived = false;
        updateData.lastReadAt = new Date();
      }
      if (action === "mark_unread") {
        const latestIncomingMessage = await prisma.message.findFirst({
          where: {
            conversationId,
            senderId: { not: session.user.id },
            deleted: false,
            deletedByUsers: {
              not: {
                contains: `"${session.user.id}"`,
              },
            },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            createdAt: true,
          },
        });

        if (latestIncomingMessage) {
          updateData.lastReadAt = new Date(
            latestIncomingMessage.createdAt.getTime() - 1,
          );
        }
      }

      if (Object.keys(updateData).length === 0) {
        return NextResponse.json({ success: true });
      }

      const updatedParticipant = await prisma.conversationParticipant.update({
        where: {
          conversationId_userId: {
            conversationId,
            userId: session.user.id,
          },
        },
        data: updateData,
      });

      return NextResponse.json(updatedParticipant);
    }

    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  } catch (error) {
    logger.error("Error updating conversation:", error);
    return NextResponse.json(
      { error: "Failed to update conversation" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ conversationId: string }> },
) {
  const params = await props.params;
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { conversationId } = params;

    // Require conversation membership.
    const participant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!participant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // For now, we'll implement a "soft delete" per user by archiving it.
    // True deletion usually requires deleting for everyone or handling intricate state.
    // If you want to delete for everyone (e.g. if admin), logic would be different.
    // Here we just archive it for the user so it disappears from their list.

    await (prisma.conversationParticipant as any).update({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
      data: {
        deleted: true,
        archived: false, // Ensure it's not in archived list
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error deleting conversation:", error);
    return NextResponse.json(
      { error: "Failed to delete conversation" },
      { status: 500 },
    );
  }
}
