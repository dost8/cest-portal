import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { withAvatarUrl } from "@/lib/avatar-url";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q")?.trim() || "";
    const rawLimit = Number.parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isNaN(rawLimit)
      ? 20
      : Math.min(50, Math.max(1, rawLimit));

    const users = await prisma.user.findMany({
      where: {
        deleted: false,
        active: true,
        id: { not: session.user.id },
        ...(query.length >= 2
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { email: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
        role: true,
      },
      orderBy: { name: "asc" },
      take: limit,
    });

    return NextResponse.json(users.map(withAvatarUrl));
  } catch (error) {
    logger.error("Error fetching users for chat:", error);
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 },
    );
  }
}
