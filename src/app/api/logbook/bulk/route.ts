import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { invalidateLogbookCache } from "@/lib/db-cache";
import { getLogbookScopeFilter } from "@/lib/logbook-data";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

const MAX_BULK_ENTRY_IDS = 500;

export async function POST(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { action, entryIds, type, newStatus } = body;

  if (!entryIds || !Array.isArray(entryIds) || entryIds.length === 0) {
    return NextResponse.json(
      { error: "entryIds is required" },
      { status: 400 },
    );
  }

  const sanitizedEntryIds = Array.from(
    new Set(
      entryIds.filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0,
      ),
    ),
  ).slice(0, MAX_BULK_ENTRY_IDS);

  if (sanitizedEntryIds.length === 0) {
    return NextResponse.json(
      { error: "entryIds must include valid IDs" },
      { status: 400 },
    );
  }

  const validTypes = ["internal", "incoming", "outgoing"];
  if (!validTypes.includes(type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const scopeFilter = getLogbookScopeFilter(session.user as any);
  const scopedWhere: Prisma.LogbookWhereInput = {
    id: { in: sanitizedEntryIds },
    type,
    ...(scopeFilter ?? {}),
  };

  if (action === "delete") {
    if (!hasPermission(session.user as any, Permissions.LOGBOOK_DELETE)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const result = await prisma.logbook.deleteMany({ where: scopedWhere });
    invalidateLogbookCache();
    return NextResponse.json({ success: true, deletedCount: result.count });
  }

  if (action === "updateStatus") {
    if (!hasPermission(session.user as any, Permissions.LOGBOOK_MANAGE)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!newStatus) {
      return NextResponse.json(
        { error: "newStatus is required" },
        { status: 400 },
      );
    }
    const result = await prisma.logbook.updateMany({
      where: scopedWhere,
      data: { status: String(newStatus) },
    });
    invalidateLogbookCache();
    return NextResponse.json({ success: true, updatedCount: result.count });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
