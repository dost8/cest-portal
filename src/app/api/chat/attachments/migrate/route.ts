import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  buildChatAttachmentRef,
  parseLegacyChatAttachmentUrl,
} from "@/lib/chat-attachments";
import { logger } from "@/lib/logger";

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;

export async function POST(req: NextRequest) {
  try {
    const session = await auth();

    if (
      !session?.user ||
      !hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const dryRun = Boolean(body?.dryRun);
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, Number(body?.limit) || DEFAULT_LIMIT),
    );

    const attachments = await prisma.messageAttachment.findMany({
      where: {
        fileUrl: {
          contains: "/storage/v1/object/public/",
        },
      },
      orderBy: {
        createdAt: "asc",
      },
      take: limit,
      select: {
        id: true,
        fileUrl: true,
        fileName: true,
        messageId: true,
      },
    });

    const candidates = attachments
      .map((attachment) => {
        const parsed = parseLegacyChatAttachmentUrl(attachment.fileUrl);
        if (!parsed) {
          return null;
        }

        return {
          ...attachment,
          nextFileUrl: buildChatAttachmentRef(parsed.bucket, parsed.filePath),
        };
      })
      .filter((attachment): attachment is NonNullable<typeof attachment> =>
        Boolean(attachment),
      );

    let migrated = 0;

    if (!dryRun) {
      for (const attachment of candidates) {
        await prisma.messageAttachment.update({
          where: { id: attachment.id },
          data: { fileUrl: attachment.nextFileUrl },
        });
        migrated += 1;
      }
    }

    return NextResponse.json({
      success: true,
      dryRun,
      scanned: attachments.length,
      candidates: candidates.length,
      migrated: dryRun ? 0 : migrated,
      remainingEstimate: Math.max(0, attachments.length - candidates.length),
      preview: candidates.slice(0, 10).map((attachment) => ({
        id: attachment.id,
        fileName: attachment.fileName,
        messageId: attachment.messageId,
        from: attachment.fileUrl,
        to: attachment.nextFileUrl,
      })),
    });
  } catch (error) {
    logger.error("Error migrating chat attachments:", error);
    return NextResponse.json(
      { error: "Failed to migrate chat attachments" },
      { status: 500 },
    );
  }
}
