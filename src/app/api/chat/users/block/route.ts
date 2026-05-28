import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { blockUserSchema } from "@/lib/chat-security";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = blockUserSchema.safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid block request" },
        { status: 400 },
      );
    }

    const { targetUserId, action } = parsed.data;
    if (targetUserId === session.user.id) {
      return NextResponse.json(
        { error: "Cannot block yourself" },
        { status: 400 },
      );
    }

    if (action === "block") {
      const target = await prisma.user.findFirst({
        where: { id: targetUserId, active: true, deleted: false },
        select: { id: true },
      });

      if (!target) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }

      // Avoid duplicate block rows.
      const existing = await prisma.blockedUser.findUnique({
        where: {
          blockerId_blockedId: {
            blockerId: session.user.id,
            blockedId: targetUserId,
          },
        },
      });

      if (!existing) {
        await prisma.blockedUser.create({
          data: {
            blockerId: session.user.id,
            blockedId: targetUserId,
          },
        });
      }
    } else if (action === "unblock") {
      try {
        await prisma.blockedUser.delete({
          where: {
            blockerId_blockedId: {
              blockerId: session.user.id,
              blockedId: targetUserId,
            },
          },
        });
      } catch {
        // Ignore if not found
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("Block error:", error);
    return NextResponse.json(
      { error: "Failed to update block status" },
      { status: 500 },
    );
  }
}

export async function GET(_req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json([], { status: 401 });

    const blocked = await prisma.blockedUser.findMany({
      where: { blockerId: session.user.id },
      select: { blockedId: true },
    });

    return NextResponse.json(blocked.map((b) => b.blockedId));
  } catch {
    return NextResponse.json([], { status: 500 });
  }
}
