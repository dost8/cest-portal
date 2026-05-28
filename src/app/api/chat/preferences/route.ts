import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  mergeChatPreferences,
  parseChatPreferences,
} from "@/lib/chat-preferences";
import { logger } from "@/lib/logger";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { preferences: true },
    });

    return NextResponse.json(parseChatPreferences(user?.preferences));
  } catch (error) {
    logger.error("Error fetching chat preferences:", error);
    return NextResponse.json(
      { error: "Failed to fetch chat preferences" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { readReceipts } = await req.json();

    if (typeof readReceipts !== "boolean") {
      return NextResponse.json(
        { error: "readReceipts must be a boolean" },
        { status: 400 },
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { preferences: true },
    });

    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        preferences: mergeChatPreferences(existingUser?.preferences, {
          readReceipts,
        }),
      },
      select: { preferences: true },
    });

    return NextResponse.json(parseChatPreferences(updated.preferences));
  } catch (error) {
    logger.error("Error updating chat preferences:", error);
    return NextResponse.json(
      { error: "Failed to update chat preferences" },
      { status: 500 },
    );
  }
}
