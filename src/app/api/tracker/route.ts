import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TrackingService } from "@/lib/tracking-service";
import { Prisma, TrackingRouteType } from "@prisma/client";
import { logger } from "@/lib/logger";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

type TrackerSortField = "documentNo" | "title" | "createdAt" | "lastTimestamp";

const TRACKER_SORT_FIELDS = [
  "documentNo",
  "title",
  "createdAt",
  "lastTimestamp",
] as const;

function getTrackerOrderBy(sortBy: string, sortDir: "asc" | "desc") {
  const field = TRACKER_SORT_FIELDS.includes(sortBy as TrackerSortField)
    ? (sortBy as TrackerSortField)
    : "createdAt";

  const direction = sortDir === "asc" ? "asc" : "desc";
  const sortFragments: Record<
    TrackerSortField,
    Record<"asc" | "desc", Prisma.Sql>
  > = {
    documentNo: {
      asc: Prisma.sql`"documentNo" ASC NULLS LAST, "id" DESC`,
      desc: Prisma.sql`"documentNo" DESC NULLS LAST, "id" DESC`,
    },
    title: {
      asc: Prisma.sql`"title" ASC NULLS LAST, "id" DESC`,
      desc: Prisma.sql`"title" DESC NULLS LAST, "id" DESC`,
    },
    createdAt: {
      asc: Prisma.sql`"createdAt" ASC NULLS LAST, "id" DESC`,
      desc: Prisma.sql`"createdAt" DESC NULLS LAST, "id" DESC`,
    },
    lastTimestamp: {
      asc: Prisma.sql`"lastTimestamp" ASC NULLS LAST, "id" DESC`,
      desc: Prisma.sql`"lastTimestamp" DESC NULLS LAST, "id" DESC`,
    },
  };

  return sortFragments[field][direction];
}

function buildTrackerWhere({
  search,
  status,
  unit,
}: {
  search: string;
  status: string;
  unit: string;
}) {
  const filters: Prisma.Sql[] = [];

  if (search) {
    const pattern = `%${search}%`;
    filters.push(
      Prisma.sql`("documentNo" ILIKE ${pattern} OR "title" ILIKE ${pattern})`,
    );
  }

  if (status && status !== "All") {
    filters.push(Prisma.sql`"lastAction" = ${status}`);
  }

  if (unit && unit !== "All") {
    filters.push(Prisma.sql`"lastOffice" = ${unit}`);
  }

  return filters.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`
    : Prisma.empty;
}

const trackerRowsCte = Prisma.sql`
  WITH latest_logs AS (
    SELECT DISTINCT ON ("documentId")
      "documentId",
      "timestamp",
      "classification",
      "metadata",
      "remarks",
      "name",
      "toStatus"
    FROM "CestTrackingLog"
    WHERE "remarks" IS NULL OR "remarks" NOT LIKE 'Document Created%'
    ORDER BY "documentId", "timestamp" DESC, "id" DESC
  ),
  log_counts AS (
    SELECT "documentId", COUNT(*)::int AS "trackingLogCount"
    FROM "CestTrackingLog"
    GROUP BY "documentId"
  ),
  tracker_rows AS (
    SELECT
      d."id",
      d."documentNo",
      d."title",
      d."formLink",
      d."currentStatus"::text AS "currentStatus",
      d."createdAt",
      d."updatedAt",
      d."routeType"::text AS "routeType",
      d."origin"::text AS "origin",
      ll."name" AS "lastPerson",
      ll."timestamp" AS "lastTimestamp",
      ll."remarks" AS "lastRemarks",
      CASE
        WHEN ll."metadata" IS NOT NULL
          AND ll."metadata" ~ '^\\s*\\{'
          AND ll."metadata"::jsonb ->> 'action' IN ('Received', 'Released', 'Forwarded')
          THEN ll."metadata"::jsonb ->> 'action'
        WHEN ll."classification"::text = 'INCOMING' THEN 'Received'
        WHEN ll."classification"::text = 'OUTGOING' THEN 'Released'
        WHEN ll."classification"::text = 'INTERNAL' THEN 'Forwarded'
        ELSE NULL
      END AS "lastAction",
      COALESCE(
        CASE
          WHEN ll."metadata" IS NOT NULL AND ll."metadata" ~ '^\\s*\\{'
            THEN ll."metadata"::jsonb ->> 'unitOffice'
          ELSE NULL
        END,
        CASE
          WHEN ll."metadata" IS NOT NULL AND ll."metadata" ~ '^\\s*\\{'
            THEN ll."metadata"::jsonb ->> 'location'
          ELSE NULL
        END,
        ll."toStatus"::text
      ) AS "lastOffice",
      GREATEST(COALESCE(lc."trackingLogCount", 0) - 1, 0) AS "totalActions"
    FROM "CestDocument" d
    LEFT JOIN latest_logs ll ON ll."documentId" = d."id"
    LEFT JOIN log_counts lc ON lc."documentId" = d."id"
  )
`;

// GET /api/tracker — List documents with search/filter/pagination
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";
  const unit = searchParams.get("unit") || "";
  const page = parseInt(searchParams.get("page") || "1", 10);
  const limit = Math.min(
    100,
    Math.max(
      1,
      parseInt(
        searchParams.get("pageSize") || searchParams.get("limit") || "10",
        10,
      ),
    ),
  );
  const sortBy = searchParams.get("sortBy") || "createdAt";
  const sortDir = searchParams.get("sortDir") === "asc" ? "asc" : "desc";
  const safePage = Math.max(1, Number.isNaN(page) ? 1 : page);
  const offset = (safePage - 1) * limit;
  const whereSql = buildTrackerWhere({ search, status, unit });
  const orderBySql = getTrackerOrderBy(sortBy, sortDir);

  const rows = await prisma.$queryRaw<
    Array<{
      id: number;
      documentNo: string;
      title: string;
      formLink: string | null;
      currentStatus: string;
      lastPerson: string | null;
      lastTimestamp: Date | null;
      lastRemarks: string | null;
      lastAction: string | null;
      lastOffice: string | null;
      totalActions: number;
      createdAt: Date;
      updatedAt: Date;
      routeType: string;
      origin: string;
      totalCount: bigint | number;
    }>
  >(Prisma.sql`
    ${trackerRowsCte}
    SELECT *, COUNT(*) OVER() AS "totalCount"
    FROM tracker_rows
    ${whereSql}
    ORDER BY ${orderBySql}
    LIMIT ${limit} OFFSET ${offset}
  `);

  const totalCount = rows.length > 0 ? Number(rows[0].totalCount || 0) : 0;
  const results = rows.map(
    ({ totalCount: _totalCount, lastOffice, ...row }) => ({
      ...row,
      lastOffice,
      lastUnit: lastOffice,
      lastLocation: lastOffice,
      totalActions: Number(row.totalActions || 0),
    }),
  );

  return NextResponse.json({
    documents: results,
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
  });
}

// POST /api/tracker — Create new document
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.TRACKER_MANAGE)) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { title, formLink, routeType, description } = body;

  if (!title || typeof title !== "string" || title.trim().length === 0) {
    return NextResponse.json({ message: "Title is required" }, { status: 400 });
  }

  // Generate Document Number
  const year = new Date().getFullYear();
  const prefix = `CEST-${year}-`;

  // Find the last document number for this year to increment
  // We need to be careful with concurrency here but for now simple findFirst is okay
  const lastDoc = await prisma.cestDocument.findFirst({
    where: { documentNo: { startsWith: prefix } },
    orderBy: { documentNo: "desc" },
  });

  let nextNumber = 1;
  if (lastDoc) {
    const parts = lastDoc.documentNo.split("-");
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      nextNumber = lastNum + 1;
    }
  }

  const documentNo = `${prefix}${String(nextNumber).padStart(3, "0")}`;

  // Default to PSTO_INITIATED if not provided
  const selectedRouteType =
    routeType === "TO_INITIATED"
      ? TrackingRouteType.TO_INITIATED
      : TrackingRouteType.PSTO_INITIATED;

  try {
    const document = await TrackingService.createDocument({
      title: title.trim(),
      documentNo,
      routeType: selectedRouteType,
      description: description || formLink, // Use description or map formLink to it if needed
      userId: session.user.id,
    });

    // If formLink is separate, update it
    if (formLink) {
      await prisma.cestDocument.update({
        where: { id: document.id },
        data: { formLink },
      });
    }

    return NextResponse.json(
      {
        id: document.id,
        document_no: document.documentNo,
        title: document.title,
      },
      { status: 201 },
    );
  } catch (error) {
    logger.error("Failed to create document:", error);
    return NextResponse.json(
      { message: "Internal Server Error" },
      { status: 500 },
    );
  }
}
