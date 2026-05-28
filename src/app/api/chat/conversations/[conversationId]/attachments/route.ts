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
    const type = searchParams.get("type"); // 'media' or 'files'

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
        fileType:
          type === "media"
            ? { startsWith: "image/" }
            : { not: { startsWith: "image/" } },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 50, // Limit for now
    });

    return NextResponse.json(await resolveChatAttachments(attachments));
  } catch (error) {
    logger.error("Error fetching attachments:", error);
    return NextResponse.json(
      { error: "Failed to fetch attachments" },
      { status: 500 },
    );
  }
}
