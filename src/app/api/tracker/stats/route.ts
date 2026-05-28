import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

// GET /api/tracker/stats — Aggregate stats for the tracker dashboard
export async function GET() {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const rows = await prisma.$queryRaw<
    Array<{
      totalDocuments: bigint | number;
      receivedCount: bigint | number;
      releasedCount: bigint | number;
      forwardedCount: bigint | number;
      noActivityCount: bigint | number;
    }>
  >(Prisma.sql`
    WITH latest_logs AS (
      SELECT DISTINCT ON ("documentId")
        "documentId",
        "classification",
        "metadata",
        "remarks"
      FROM "CestTrackingLog"
      WHERE "remarks" IS NULL OR "remarks" NOT LIKE 'Document Created%'
      ORDER BY "documentId", "timestamp" DESC, "id" DESC
    ),
    latest_actions AS (
      SELECT
        d."id",
        CASE
          WHEN ll."metadata" IS NOT NULL
            AND ll."metadata" ~ '^\\s*\\{'
            AND ll."metadata"::jsonb ->> 'action' IN ('Received', 'Released', 'Forwarded')
            THEN ll."metadata"::jsonb ->> 'action'
          WHEN ll."classification"::text = 'INCOMING' THEN 'Received'
          WHEN ll."classification"::text = 'OUTGOING' THEN 'Released'
          WHEN ll."classification"::text = 'INTERNAL' THEN 'Forwarded'
          ELSE NULL
        END AS "lastAction"
      FROM "CestDocument" d
      LEFT JOIN latest_logs ll ON ll."documentId" = d."id"
    )
    SELECT
      COUNT(*)::bigint AS "totalDocuments",
      COUNT(*) FILTER (WHERE "lastAction" = 'Received')::bigint AS "receivedCount",
      COUNT(*) FILTER (WHERE "lastAction" = 'Released')::bigint AS "releasedCount",
      COUNT(*) FILTER (WHERE "lastAction" = 'Forwarded')::bigint AS "forwardedCount",
      COUNT(*) FILTER (WHERE "lastAction" IS NULL)::bigint AS "noActivityCount"
    FROM latest_actions
  `);

  const stats = rows[0] || {
    totalDocuments: 0,
    receivedCount: 0,
    releasedCount: 0,
    forwardedCount: 0,
    noActivityCount: 0,
  };

  return NextResponse.json({
    totalDocuments: Number(stats.totalDocuments || 0),
    receivedCount: Number(stats.receivedCount || 0),
    releasedCount: Number(stats.releasedCount || 0),
    forwardedCount: Number(stats.forwardedCount || 0),
    noActivityCount: Number(stats.noActivityCount || 0),
  });
}
