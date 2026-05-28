import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { logger } from "@/lib/logger";

export async function GET(_req: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    // Test basic connection
    await prisma.$queryRaw`SELECT 1`;

    // Verify the CEST documents table has data.
    const docCount = await prisma.cestDocument.count();

    // Get sample documents
    const docs = await prisma.cestDocument.findMany({
      select: { documentNo: true, title: true },
      take: 5,
      orderBy: { documentNo: "asc" },
    });

    return NextResponse.json({
      success: true,
      message: "Database test successful",
      docCount,
      sampleDocs: docs,
    });
  } catch (error: any) {
    logger.error("Database test failed:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Database test failed",
        error: error.message,
      },
      { status: 500 },
    );
  }
}
