import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

const CHAT_PRESENCE_WRITE_INTERVAL_MS = 2 * 60 * 1000;

export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const now = new Date();
    const staleBefore = new Date(
      now.getTime() - CHAT_PRESENCE_WRITE_INTERVAL_MS,
    );
    const result = await prisma.user.updateMany({
      where: {
        id: session.user.id,
        OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: staleBefore } }],
      },
      data: { lastActiveAt: now },
    });

    return NextResponse.json({ success: true, skipped: result.count === 0 });
  } catch (error) {
    logger.error("Error updating presence:", error);
    return NextResponse.json(
      { error: "Failed to update presence" },
      { status: 500 },
    );
  }
}
