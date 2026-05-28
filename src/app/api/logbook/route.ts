import { auth } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { invalidateLogbookCache } from "@/lib/db-cache";
import {
  getLogbookDuplicateGroups,
  getLogbookPageData,
  VALID_LOGBOOK_TYPES,
} from "@/lib/logbook-data";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import {
  ensureTrackerDocumentForLogbookEntry,
  generateTrackerDocumentNo,
} from "@/lib/logbook-tracker";
import { deleteStoredFile } from "@/lib/supabase";
import { getScopedProvince, normalizeProvinceName } from "@/lib/permissions";

const VALID_TYPES = new Set<string>(VALID_LOGBOOK_TYPES);

const parseAttachmentLinks = (links: unknown): string[] => {
  if (!links) return [];
  if (Array.isArray(links)) {
    return links.filter((link): link is string => typeof link === "string");
  }
  if (typeof links === "string") {
    try {
      const parsed = JSON.parse(links);
      return Array.isArray(parsed)
        ? parsed.filter((link): link is string => typeof link === "string")
        : [];
    } catch {
      return [];
    }
  }
  return [];
};

const normalizeLogbookPayload = (payload: Record<string, unknown>) => {
  const normalized = { ...payload } as Record<string, any>;

  if (normalized.date) normalized.date = new Date(String(normalized.date));
  if (normalized.dateReleasedCheck) {
    normalized.dateReleasedCheck = new Date(
      String(normalized.dateReleasedCheck),
    );
  }
  if (normalized.amount && typeof normalized.amount === "string") {
    normalized.amount = parseFloat(normalized.amount) || null;
  }

  normalized.attachmentLinks = JSON.stringify(
    parseAttachmentLinks(normalized.attachmentLinks),
  );

  return normalized;
};

function getLogbookEntryProvinceForWrite(
  user: any,
  requestedProvince?: unknown,
) {
  const scopedProvince = getScopedProvince(user);
  if (scopedProvince) return scopedProvince;

  if (typeof requestedProvince === "string") {
    return normalizeProvinceName(requestedProvince);
  }

  return normalizeProvinceName(user.province);
}

function canAccessLogbookEntry(user: any, entry: { province?: string | null }) {
  const scopedProvince = getScopedProvince(user);
  if (!scopedProvince) return true;

  return (
    Boolean(entry.province) &&
    normalizeProvinceName(entry.province) === scopedProvince
  );
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.LOGBOOK_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "internal";
  const mode = searchParams.get("mode");

  if (!VALID_TYPES.has(type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  if (mode === "duplicates") {
    const groups = await getLogbookDuplicateGroups(
      type as any,
      session.user as any,
    );
    return NextResponse.json({ groups });
  }

  if (mode === "next-code") {
    if (!hasPermission(session.user as any, Permissions.LOGBOOK_MANAGE)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const code = await prisma.$transaction((tx) =>
      generateTrackerDocumentNo(tx),
    );
    return NextResponse.json({ code });
  }

  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") || "10", 10);
  const sortBy = searchParams.get("sortBy") || "date";
  const sortOrder: Prisma.SortOrder =
    searchParams.get("sortOrder") === "asc" ? "asc" : "desc";
  const page = Number.isNaN(rawPage) ? 1 : Math.max(1, rawPage);
  const limit = Number.isNaN(rawLimit)
    ? 25
    : Math.min(100, Math.max(1, rawLimit));

  const data = await getLogbookPageData({
    type: type as any,
    search: searchParams.get("search"),
    status: searchParams.get("status"),
    startDate: searchParams.get("startDate"),
    endDate: searchParams.get("endDate"),
    page,
    limit,
    sortBy,
    sortOrder,
    viewer: session.user as any,
  });

  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.LOGBOOK_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { type, ...data } = body;

  if (!VALID_TYPES.has(type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const item = await prisma.$transaction(async (tx) => {
    const trackerCode = await ensureTrackerDocumentForLogbookEntry(tx, {
      code: typeof data.code === "string" ? data.code : null,
      title: String(data.documentTitle || "").trim(),
      remarks: typeof data.remarks === "string" ? data.remarks : null,
      type,
      userId: session.user.id,
      userName: session.user.name || "System",
    });

    return tx.logbook.create({
      data: {
        ...(normalizeLogbookPayload({
          ...data,
          code: trackerCode,
          province: getLogbookEntryProvinceForWrite(
            session.user,
            data.province,
          ),
        }) as any),
        type,
      },
    });
  });

  invalidateLogbookCache();
  return NextResponse.json(item, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.LOGBOOK_MANAGE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { id, type, ...data } = body;

  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  if (!VALID_TYPES.has(type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const existing = await prisma.logbook.findUnique({ where: { id } });
  if (!existing)
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  if (!canAccessLogbookEntry(session.user, existing)) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }
  const previousAttachmentLinks = parseAttachmentLinks(
    existing.attachmentLinks,
  );
  const nextAttachmentLinks = Object.prototype.hasOwnProperty.call(
    data,
    "attachmentLinks",
  )
    ? parseAttachmentLinks(data.attachmentLinks)
    : previousAttachmentLinks;

  const item = await prisma.$transaction(async (tx) => {
    const trackerCode = await ensureTrackerDocumentForLogbookEntry(tx, {
      code: typeof data.code === "string" ? data.code : existing.code,
      title: String(data.documentTitle || existing.documentTitle || "").trim(),
      remarks:
        typeof data.remarks === "string" ? data.remarks : existing.remarks,
      type,
      userId: session.user.id,
      userName: session.user.name || "System",
    });

    return tx.logbook.update({
      where: { id },
      data: normalizeLogbookPayload({
        ...data,
        code: trackerCode,
        province:
          existing.province ??
          getLogbookEntryProvinceForWrite(session.user, data.province),
      }) as any,
    });
  });

  const removedAttachmentLinks = previousAttachmentLinks.filter(
    (link) => !nextAttachmentLinks.includes(link),
  );
  await Promise.all(
    removedAttachmentLinks.map((link) => deleteStoredFile(link)),
  );

  invalidateLogbookCache();
  return NextResponse.json(item);
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.LOGBOOK_DELETE)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const type = searchParams.get("type");

  if (!id || !type)
    return NextResponse.json(
      { error: "ID and type required" },
      { status: 400 },
    );

  if (!VALID_TYPES.has(type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const existing = await prisma.logbook.findUnique({ where: { id } });
  if (!existing)
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  if (!canAccessLogbookEntry(session.user, existing)) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }
  await Promise.all(
    parseAttachmentLinks(existing.attachmentLinks).map((link) =>
      deleteStoredFile(link),
    ),
  );
  await prisma.logbook.delete({ where: { id } });

  invalidateLogbookCache();
  return NextResponse.json({ success: true });
}
