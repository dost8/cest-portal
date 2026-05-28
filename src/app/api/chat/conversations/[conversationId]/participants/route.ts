import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { broadcastMessage } from "@/lib/supabase-server";
import { resolveChatAttachments } from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";
import {
  participantAddSchema,
  participantNicknameSchema,
} from "@/lib/chat-security";

// POST: Add a participant
export async function POST(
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
    const parsed = participantAddSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "A valid email is required" },
        { status: 400 },
      );
    }

    const email = parsed.data.email.toLowerCase();

    // Verify current user is in the conversation
    const currentParticipant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!currentParticipant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Only group chats manage participants.
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (conversation?.type !== "GROUP") {
      return NextResponse.json(
        { error: "Cannot add members to a direct chat" },
        { status: 400 },
      );
    }

    // Find user to add
    const userToAdd = await prisma.user.findUnique({
      where: { email },
    });

    if (!userToAdd || !userToAdd.active || userToAdd.deleted) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Avoid duplicate memberships.
    const existingParticipant = await prisma.conversationParticipant.findUnique(
      {
        where: {
          conversationId_userId: {
            conversationId,
            userId: userToAdd.id,
          },
        },
      },
    );

    if (existingParticipant) {
      return NextResponse.json(
        { error: "User is already a member" },
        { status: 400 },
      );
    }

    // Add participant
    const newParticipant = await prisma.conversationParticipant.create({
      data: {
        conversationId,
        userId: userToAdd.id,
      },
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
    });

    // Create system message
    const systemMessage = await prisma.message.create({
      data: {
        conversationId,
        senderId: session.user.id,
        content: `added ${userToAdd.name} to the group.`,
        // We could use a specific 'type' field for system messages, but for now text is fine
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
        reactions: {
          include: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    await broadcastMessage(`chat:${conversationId}`, "new-message", {
      ...systemMessage,
      sender: withAvatarUrl(systemMessage.sender),
      attachments: await resolveChatAttachments(systemMessage.attachments),
    });

    return NextResponse.json({
      ...newParticipant,
      user: withAvatarUrl(newParticipant.user),
    });
  } catch (error) {
    logger.error("Error adding participant:", error);
    return NextResponse.json(
      { error: "Failed to add participant" },
      { status: 500 },
    );
  }
}

// PATCH: Update participant (e.g. Nickname)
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
    const parsed = participantNicknameSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid participant update" },
        { status: 400 },
      );
    }

    const { targetUserId, nickname } = parsed.data;

    // Verify current user is in the conversation
    const currentParticipant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!currentParticipant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Determine target user (default to self if not provided)
    const userIdToUpdate = targetUserId || session.user.id;
    if (userIdToUpdate !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Update nickname
    const updated = await prisma.conversationParticipant.update({
      where: {
        conversationId_userId: {
          conversationId,
          userId: userIdToUpdate,
        },
      },
      data: { nickname },
    });

    return NextResponse.json(updated);
  } catch (error) {
    logger.error("Error updating participant:", error);
    return NextResponse.json(
      { error: "Failed to update participant" },
      { status: 500 },
    );
  }
}

// DELETE: Leave group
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

    // Verify current user is in the conversation
    const currentParticipant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!currentParticipant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Remove participant
    await prisma.conversationParticipant.delete({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    // Create system message
    const systemMessage = await prisma.message.create({
      data: {
        conversationId,
        senderId: session.user.id,
        content: `left the group.`,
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
        reactions: {
          include: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    await broadcastMessage(`chat:${conversationId}`, "new-message", {
      ...systemMessage,
      sender: withAvatarUrl(systemMessage.sender),
      attachments: await resolveChatAttachments(systemMessage.attachments),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Error leaving group:", error);
    return NextResponse.json(
      { error: "Failed to leave group" },
      { status: 500 },
    );
  }
}
