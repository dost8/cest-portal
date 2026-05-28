import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveChatAttachments } from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";

export async function GET(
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
    const { searchParams } = new URL(req.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "60", 10);
    const limit = Number.isNaN(rawLimit)
      ? 60
      : Math.min(120, Math.max(1, rawLimit));
    const cursor = searchParams.get("cursor");

    // Verify participant
    const isParticipant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!isParticipant)
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const attachments = await prisma.messageAttachment.findMany({
      where: {
        message: {
          conversationId,
          deleted: false,
          deletedByUsers: {
            not: {
              contains: `"${session.user.id}"`,
            },
          },
        },
      },
      take: limit + 1,
      skip: cursor ? 1 : 0,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        fileUrl: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        createdAt: true,
        message: {
          select: {
            createdAt: true,
          },
        },
      },
    });

    const hasMore = attachments.length > limit;
    const pageAttachments = hasMore ? attachments.slice(0, limit) : attachments;
    const resolvedAttachments = await resolveChatAttachments(pageAttachments);
    const media: any[] = [];
    const files: any[] = [];

    for (const att of resolvedAttachments) {
      const item = {
        id: att.id,
        fileUrl: att.fileUrl,
        fileName: att.fileName,
        fileType: att.fileType,
        fileSize: att.fileSize,
        createdAt: att.message.createdAt,
      };

      if (
        att.fileType.startsWith("image/") ||
        att.fileType.startsWith("video/")
      ) {
        media.push(item);
      } else {
        files.push(item);
      }
    }

    return NextResponse.json({
      media,
      files,
      nextCursor: hasMore
        ? pageAttachments[pageAttachments.length - 1]?.id
        : undefined,
    });
  } catch (error) {
    logger.error("Error fetching media:", error);
    return NextResponse.json(
      { error: "Failed to fetch media" },
      { status: 500 },
    );
  }
}
