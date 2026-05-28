import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { sanitizeId, sanitizeString } from "@/lib/sanitize";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";

const VALID_DELIVERY_CHANNELS = new Set(["EMAIL", "IN_APP"]);
const VALID_DELIVERY_STATUSES = new Set([
  "sent",
  "delivered",
  "failed",
  "bounced",
  "pending",
]);

function sanitizeDeliveryMetadata(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "{}";

  const metadata = JSON.stringify(value);
  return metadata.length <= 5_000 ? metadata : "{}";
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
  const pageSize = Math.min(
    100,
    Math.max(10, parseInt(searchParams.get("pageSize") || "10")),
  );
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  const ruleId = sanitizeId(searchParams.get("ruleId") || "");
  const channel = sanitizeString(
    searchParams.get("channel") || "",
    20,
  ).toUpperCase();
  const status = sanitizeString(
    searchParams.get("status") || "",
    20,
  ).toLowerCase();
  if (ruleId) where.ruleId = ruleId;
  if (VALID_DELIVERY_CHANNELS.has(channel)) where.channel = channel;
  if (VALID_DELIVERY_STATUSES.has(status)) where.status = status;

  const startDate = searchParams.get("startDate")
    ? new Date(searchParams.get("startDate")!)
    : null;
  const endDate = searchParams.get("endDate")
    ? new Date(searchParams.get("endDate")!)
    : null;
  const hasValidDateRange =
    startDate &&
    endDate &&
    !Number.isNaN(startDate.getTime()) &&
    !Number.isNaN(endDate.getTime());
  if (hasValidDateRange) {
    where.sentAt = {
      gte: startDate,
      lte: endDate,
    };
  }

  const [reports, total] = await Promise.all([
    prisma.notificationLog.findMany({
      where,
      orderBy: { sentAt: "desc" },
      skip,
      take: pageSize,
    }),
    prisma.notificationLog.count({ where }),
  ]);

  const statsWhere: Record<string, unknown> = {};
  if (hasValidDateRange) {
    statsWhere.sentAt = {
      gte: startDate,
      lte: endDate,
    };
  }

  const stats = await prisma.notificationLog.groupBy({
    by: ["status", "channel"],
    where: statsWhere,
    _count: { id: true },
  });

  const deliveryStats = {
    total: total,
    sent: stats
      .filter((s: any) => s.status === "sent")
      .reduce((acc: number, s: any) => acc + s._count.id, 0),
    delivered: stats
      .filter((s: any) => s.status === "delivered")
      .reduce((acc: number, s: any) => acc + s._count.id, 0),
    failed: stats
      .filter((s: any) => s.status === "failed")
      .reduce((acc: number, s: any) => acc + s._count.id, 0),
    byChannel: stats.reduce(
      (acc: Record<string, Record<string, number>>, s: any) => {
        if (!acc[s.channel])
          acc[s.channel] = { sent: 0, delivered: 0, failed: 0 };
        acc[s.channel][s.status] = s._count.id;
        return acc;
      },
      {} as Record<string, Record<string, number>>,
    ),
  };

  return noStoreMutationJson({
    reports,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    stats: deliveryStats,
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return noStoreMutationJson({ message: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return noStoreMutationJson({ message: "Forbidden" }, { status: 403 });
  }

  const freshSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before creating notification delivery records.",
  );
  if (freshSessionError) return freshSessionError;

  const body = await req.json().catch(() => null);
  const ruleId = sanitizeId(
    typeof body?.ruleId === "string" ? body.ruleId : "",
  );
  const projectId =
    typeof body?.projectId === "string"
      ? sanitizeId(body.projectId) || null
      : null;
  const channel =
    typeof body?.channel === "string" ? body.channel.trim().toUpperCase() : "";
  const recipient = sanitizeString(
    typeof body?.recipient === "string" ? body.recipient : "",
    254,
  );
  const status =
    typeof body?.status === "string" ? body.status.trim().toLowerCase() : "";
  const errorMessage = sanitizeString(
    typeof body?.errorMessage === "string" ? body.errorMessage : "",
    1_000,
  );
  const sanitizedMetadata = sanitizeDeliveryMetadata(body?.metadata);

  if (!ruleId || !channel || !recipient || !status) {
    return noStoreMutationJson(
      { error: "Missing required fields: ruleId, channel, recipient, status" },
      { status: 400 },
    );
  }

  if (!VALID_DELIVERY_CHANNELS.has(channel)) {
    return noStoreMutationJson(
      { error: "Invalid channel. Must be EMAIL or IN_APP" },
      { status: 400 },
    );
  }

  if (!VALID_DELIVERY_STATUSES.has(status)) {
    return noStoreMutationJson({ error: "Invalid status" }, { status: 400 });
  }

  // Validate recipient format (basic email or phone check)
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^[0-9+\-() ]{7,20}$/;
  if (!emailRegex.test(recipient) && !phoneRegex.test(recipient)) {
    return noStoreMutationJson(
      { error: "Invalid recipient format" },
      { status: 400 },
    );
  }

  const ruleExists = await prisma.notificationRule.findUnique({
    where: { id: ruleId },
    select: { id: true },
  });
  if (!ruleExists) {
    return noStoreMutationJson({ error: "Rule not found" }, { status: 404 });
  }

  try {
    const report = await prisma.notificationLog.create({
      data: {
        ruleId,
        projectId,
        channel,
        recipient,
        status,
        errorMsg: errorMessage || null,
        metadata: sanitizedMetadata,
        sentAt: new Date(),
        deliveredAt: status === "delivered" ? new Date() : null,
      },
    });

    await logSensitiveMutation(
      req,
      session as any,
      "NOTIFICATION_DELIVERY_CREATE",
      "notification-log",
      report.id,
      {
        ruleId,
        projectId,
        channel,
        status,
      },
    );

    return noStoreMutationJson({
      ...report,
      metadata: JSON.parse(report.metadata || "{}"),
    });
  } catch {
    return noStoreMutationJson(
      { message: "Failed to create delivery report" },
      { status: 500 },
    );
  }
}
