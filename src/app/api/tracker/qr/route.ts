import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { logger } from "@/lib/logger";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasAnyPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { getSystemSettingValues } from "@/lib/system-settings";
import { createPublicLogbookUpdateToken } from "@/lib/public-logbook-token";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";
import { getLogbookScopeFilter } from "@/lib/logbook-data";

// GET /api/tracker/qr?doc=CEST-2025-001 — Generate QR code image
export async function GET(req: NextRequest) {
  const session = await auth();
  const canGenerateQr = hasAnyPermission(session?.user as any, [
    Permissions.TRACKER_MANAGE,
    Permissions.LOGBOOK_MANAGE,
  ]);

  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  if (!canGenerateQr) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const docNo = parseTrackerQrPayload(
    searchParams.get("doc") || "",
  )?.documentNo;

  if (!docNo) {
    return NextResponse.json(
      { message: "Document number is required" },
      { status: 400 },
    );
  }

  const logbookScopeFilter = getLogbookScopeFilter(session.user as any);
  const documentExists = logbookScopeFilter
    ? await prisma.logbook.findFirst({
        where: { code: docNo, ...logbookScopeFilter },
        select: { id: true },
      })
    : await prisma.cestDocument.findUnique({
        where: { documentNo: docNo },
        select: { id: true },
      });

  if (!documentExists) {
    return NextResponse.json(
      { message: "Document not found" },
      { status: 404 },
    );
  }

  const appUrls = await getSystemSettingValues([
    "NEXT_PUBLIC_BASE_URL",
    "NEXTAUTH_URL",
  ]);
  const baseUrl =
    appUrls.NEXT_PUBLIC_BASE_URL ||
    appUrls.NEXTAUTH_URL ||
    `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  const updateToken = await createPublicLogbookUpdateToken(docNo, {
    createdById: session.user.id,
  });
  const url = `${baseUrl}/track/${encodeURIComponent(docNo)}?scan=1&t=${encodeURIComponent(updateToken)}`;

  try {
    const qrBuffer = await QRCode.toBuffer(url, {
      width: 200,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" },
    });

    return new NextResponse(new Uint8Array(qrBuffer), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("QR Code generation error:", error);
    return NextResponse.json(
      { message: "Failed to generate QR code" },
      { status: 500 },
    );
  }
}
