import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ count: 0 });
    }

    const userId = session.user.id;

    const hiddenForUserPattern = `%\"${userId}\"%`;
    const unreadRows = await prisma.$queryRaw<
      Array<{ totalUnread: bigint | number | null }>
    >(Prisma.sql`
      SELECT COUNT(m.id)::bigint AS "totalUnread"
      FROM "ConversationParticipant" cp
      LEFT JOIN "Message" m
        ON m."conversationId" = cp."conversationId"
       AND m."senderId" <> cp."userId"
       AND m."deleted" = false
       AND m."createdAt" > COALESCE(cp."lastReadAt", to_timestamp(0))
       AND m."deletedByUsers" NOT LIKE ${hiddenForUserPattern}
      WHERE cp."userId" = ${userId}
        AND cp."deleted" = false
    `);

    const totalUnread = Number(unreadRows[0]?.totalUnread || 0);

    return NextResponse.json({ count: totalUnread });
  } catch (error) {
    logger.error("Error fetching unread count:", error);
    return NextResponse.json({ count: 0 });
  }
}
