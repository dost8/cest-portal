import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

const DEFAULT_TRACKER_DETAIL_LOG_LIMIT = 100;
const MAX_TRACKER_DETAIL_LOG_LIMIT = 500;

function parseDetailLogLimit(req: NextRequest) {
  const raw = Number(
    req.nextUrl.searchParams.get("limit") || DEFAULT_TRACKER_DETAIL_LOG_LIMIT,
  );
  if (!Number.isFinite(raw)) return DEFAULT_TRACKER_DETAIL_LOG_LIMIT;
  return Math.min(MAX_TRACKER_DETAIL_LOG_LIMIT, Math.max(1, Math.trunc(raw)));
}

// GET /api/tracker/[id] — Get single document with full tracking history
export async function GET(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.TRACKER_VIEW)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const id = parseInt(params.id, 10);
  if (isNaN(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400 });
  }

  const limit = parseDetailLogLimit(req);
  const document = await prisma.cestDocument.findUnique({
    where: { id },
    include: {
      trackingLogs: {
        take: limit,
        orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      },
      _count: { select: { trackingLogs: true } },
    },
  });

  if (!document) {
    return NextResponse.json(
      { message: "Document not found" },
      { status: 404 },
    );
  }

  return NextResponse.json(document);
}

// PUT /api/tracker/[id] — Update document title
export async function PUT(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const id = parseInt(params.id, 10);
  if (isNaN(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400 });
  }

  const body = await req.json();
  const { title, formLink } = body;

  if (!title || typeof title !== "string" || title.trim().length === 0) {
    return NextResponse.json({ message: "Title is required" }, { status: 400 });
  }

  const document = await prisma.cestDocument.update({
    where: { id },
    data: {
      title: title.trim(),
      ...(formLink !== undefined && { formLink: formLink?.trim() || null }),
    },
  });

  return NextResponse.json(document);
}

// DELETE /api/tracker/[id] — Delete document and its tracking log
export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const id = parseInt(params.id, 10);
  if (isNaN(id)) {
    return NextResponse.json({ message: "Invalid ID" }, { status: 400 });
  }

  // Cascade delete handles tracking logs
  await prisma.cestDocument.delete({ where: { id } });

  return NextResponse.json({ message: "Document deleted" });
}
