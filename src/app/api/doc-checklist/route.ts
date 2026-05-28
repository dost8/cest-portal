import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import {
  invalidateDocChecklistCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince, getScopedProvince } from "@/lib/permissions";
import { Prisma } from "@prisma/client";
import { getDocChecklistOverviewData } from "@/lib/doc-checklist-data";
import {
  createDefaultLiquidationDocumentLetterForm,
  parseLiquidationDocumentRemarksEnvelope,
  serializeLiquidationDocumentRemarksEnvelope,
} from "@/lib/liquidation-document-letter";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeString } from "@/lib/sanitize";

const LIQUIDATION_BOOLEAN_FIELDS = [
  "afr",
  "terminalReports",
  "par",
  "lep",
  "personnelList",
  "rci",
  "rd",
  "copyOfOr",
  "jev",
  "insuranceWarranty",
  "scheduleAP",
  "reportIncome",
  "certCompletion",
  "form14",
  "acctAfr",
  "acctLep",
] as const;

function parseNullableDate(value: unknown, field: string) {
  if (value == null || value === "") return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${field} must be a valid date`);
  }
  return date;
}

function parseNullableSeqNo(value: unknown) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("seqNo must be a positive integer");
  }
  return parsed;
}

function pickLiquidationChecklistData(
  body: Record<string, unknown>,
  existingProjectId?: string | null,
) {
  const data: Record<string, unknown> = {};

  if ("projectId" in body)
    data.projectId = body.projectId
      ? sanitizeString(String(body.projectId), 128)
      : null;
  if (!("projectId" in data) && existingProjectId !== undefined)
    data.projectId = existingProjectId;
  if ("seqNo" in body) data.seqNo = parseNullableSeqNo(body.seqNo);
  if ("dateReleased" in body)
    data.dateReleased = parseNullableDate(body.dateReleased, "dateReleased");
  if ("implementationStart" in body)
    data.implementationStart = parseNullableDate(
      body.implementationStart,
      "implementationStart",
    );
  if ("implementationEnd" in body)
    data.implementationEnd =
      sanitizeString(String(body.implementationEnd ?? ""), 120) || null;
  if ("status" in body)
    data.status =
      sanitizeString(String(body.status ?? "PENDING"), 40).toUpperCase() ||
      "PENDING";
  if ("remarks" in body)
    data.remarks = sanitizeString(String(body.remarks ?? ""), 2000) || null;
  if ("forDonation" in body)
    data.forDonation =
      sanitizeString(String(body.forDonation ?? ""), 120) || null;
  if ("liquidationLetter" in body)
    data.liquidationLetter = body.liquidationLetter;

  for (const field of LIQUIDATION_BOOLEAN_FIELDS) {
    if (field in body) data[field] = Boolean(body[field]);
  }

  return data;
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session || !session.user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const province = searchParams.get("province");
  const scopedProvince = getScopedProvince(session.user as any);
  const yearParam = searchParams.get("year");
  const status = searchParams.get("status");
  const search = searchParams.get("search")?.trim() || "";
  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") || "10", 10);
  const sortBy = searchParams.get("sortBy") || "seqNo";
  const sortOrder = searchParams.get("sortOrder") === "desc" ? "desc" : "asc";
  const year =
    yearParam &&
    yearParam !== "all" &&
    !Number.isNaN(Number.parseInt(yearParam, 10))
      ? Number.parseInt(yearParam, 10)
      : null;

  if (
    scopedProvince &&
    province &&
    province !== "all" &&
    province !== scopedProvince
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const data = await getDocChecklistOverviewData({
    scopedProvince,
    province,
    year,
    status: status && status !== "all" ? status : null,
    search,
    page: Number.isNaN(rawPage) ? 1 : Math.max(1, rawPage),
    limit: Number.isNaN(rawLimit) ? 25 : Math.min(100, Math.max(1, rawLimit)),
    sortBy,
    sortOrder,
  });

  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing liquidation checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  let safeBody: Record<string, unknown>;
  try {
    safeBody = pickLiquidationChecklistData(body as Record<string, unknown>);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error ? error.message : "Invalid checklist payload",
      },
      { status: 400 },
    );
  }
  let projectForDefaults: {
    implementingAgency: string | null;
    province: string;
  } | null = null;

  if (!safeBody.projectId) {
    return noStoreMutationJson(
      { error: "Project is required" },
      { status: 400 },
    );
  }

  if (safeBody.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: safeBody.projectId as string, deleted: false } as any,
      select: { implementingAgency: true, province: true },
    });
    if (!project)
      return noStoreMutationJson(
        { error: "Project not found" },
        { status: 404 },
      );
    if (!canAccessProvince(session.user as any, project.province)) {
      return noStoreMutationJson(
        { error: "Cannot manage checklists outside your province" },
        { status: 403 },
      );
    }
    projectForDefaults = project;

    const existingChecklist = await prisma.liquidationDocChecklist.findUnique({
      where: { projectId: safeBody.projectId as string },
      select: { id: true, remarks: true },
    });
    if (existingChecklist && !body.allowUpsert) {
      return noStoreMutationJson(
        { error: "This project already has a liquidation document checklist" },
        { status: 409 },
      );
    }
    if (existingChecklist && body.allowUpsert) {
      const defaultLetter = createDefaultLiquidationDocumentLetterForm(
        projectForDefaults || {},
      );
      const existingEnvelope = parseLiquidationDocumentRemarksEnvelope(
        existingChecklist.remarks,
        defaultLetter,
      );
      const remarks =
        safeBody.liquidationLetter !== undefined || existingEnvelope.isEnvelope
          ? serializeLiquidationDocumentRemarksEnvelope(
              String(safeBody.remarks || ""),
              safeBody.liquidationLetter ?? existingEnvelope.letter,
              defaultLetter,
            )
          : (safeBody.remarks as string | null) || null;
      delete safeBody.liquidationLetter;

      const item = await prisma.liquidationDocChecklist.update({
        where: { id: existingChecklist.id },
        data: {
          ...safeBody,
          remarks,
        } as any,
      });

      invalidateDocChecklistCache();
      invalidateProjectCache((safeBody.projectId as string) || undefined);
      await logSensitiveMutation(
        req,
        session as any,
        "LIQUIDATION_CHECKLIST_UPDATE",
        "liquidation-doc-checklist",
        item.id,
        {
          projectId: item.projectId,
        },
      );
      return noStoreMutationJson(item);
    }
  }

  try {
    const defaultLetter = createDefaultLiquidationDocumentLetterForm(
      projectForDefaults || {},
    );
    const remarks =
      safeBody.liquidationLetter !== undefined
        ? serializeLiquidationDocumentRemarksEnvelope(
            String(safeBody.remarks || ""),
            safeBody.liquidationLetter,
            defaultLetter,
          )
        : (safeBody.remarks as string | null) || null;
    delete safeBody.liquidationLetter;

    const item = await prisma.liquidationDocChecklist.create({
      data: {
        ...safeBody,
        remarks,
      } as any,
    });

    invalidateDocChecklistCache();
    invalidateProjectCache((safeBody.projectId as string) || undefined);
    await logSensitiveMutation(
      req,
      session as any,
      "LIQUIDATION_CHECKLIST_CREATE",
      "liquidation-doc-checklist",
      item.id,
      {
        projectId: item.projectId,
      },
    );
    return noStoreMutationJson(item, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return noStoreMutationJson(
        { error: "This project already has a liquidation document checklist" },
        { status: 409 },
      );
    }
    throw error;
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing liquidation checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { id, ...rawData } = body;

  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.liquidationDocChecklist.findUnique({
    where: { id },
    include: {
      project: { select: { implementingAgency: true, province: true } },
    },
  });
  if (!existing)
    return noStoreMutationJson({ error: "Item not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, existing.project?.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage checklists outside your province" },
      { status: 403 },
    );
  }

  let data: Record<string, unknown>;
  try {
    data = pickLiquidationChecklistData(
      rawData as Record<string, unknown>,
      existing.projectId,
    );
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error ? error.message : "Invalid checklist payload",
      },
      { status: 400 },
    );
  }

  if (data.projectId === undefined) {
    data.projectId = existing.projectId;
  }
  const dataProjectId =
    typeof data.projectId === "string" ? data.projectId : null;

  if (dataProjectId !== existing.projectId) {
    const project = await prisma.project.findUnique({
      where: { id: dataProjectId, deleted: false } as any,
      select: { province: true },
    });
    if (!project)
      return noStoreMutationJson(
        { error: "Project not found" },
        { status: 404 },
      );
    if (!canAccessProvince(session.user as any, project.province)) {
      return noStoreMutationJson(
        { error: "Cannot manage checklists outside your province" },
        { status: 403 },
      );
    }

    const duplicateChecklist = await prisma.liquidationDocChecklist.findUnique({
      where: { projectId: dataProjectId as string },
      select: { id: true },
    });
    if (duplicateChecklist) {
      return noStoreMutationJson(
        { error: "This project already has a liquidation document checklist" },
        { status: 409 },
      );
    }
  }

  const defaultLetter = createDefaultLiquidationDocumentLetterForm(
    existing.project || {},
  );
  const parsedExistingRemarks = parseLiquidationDocumentRemarksEnvelope(
    existing.remarks,
    defaultLetter,
  );
  if (
    data.liquidationLetter !== undefined ||
    parsedExistingRemarks.isEnvelope
  ) {
    data.remarks = serializeLiquidationDocumentRemarksEnvelope(
      String(data.remarks || ""),
      data.liquidationLetter ?? parsedExistingRemarks.letter,
      defaultLetter,
    );
  }
  delete data.liquidationLetter;

  try {
    const item = await prisma.liquidationDocChecklist.update({
      where: { id },
      data: data as any,
    });

    invalidateDocChecklistCache();
    invalidateProjectCache(dataProjectId || existing.projectId || undefined);
    await logSensitiveMutation(
      req,
      session as any,
      "LIQUIDATION_CHECKLIST_UPDATE",
      "liquidation-doc-checklist",
      item.id,
      {
        projectId: item.projectId,
      },
    );
    return noStoreMutationJson(item);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return noStoreMutationJson(
        { error: "This project already has a liquidation document checklist" },
        { status: 409 },
      );
    }
    throw error;
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.CHECKLIST_DOC_DELETE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before deleting liquidation checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existingItem = await prisma.liquidationDocChecklist.findUnique({
    where: { id },
    include: { project: { select: { province: true } } },
  });
  if (!existingItem)
    return noStoreMutationJson({ error: "Item not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, existingItem.project?.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage checklists outside your province" },
      { status: 403 },
    );
  }

  await prisma.liquidationDocChecklist.delete({ where: { id } });
  invalidateDocChecklistCache();
  invalidateProjectCache(existingItem.projectId || undefined);
  await logSensitiveMutation(
    req,
    session as any,
    "LIQUIDATION_CHECKLIST_DELETE",
    "liquidation-doc-checklist",
    id,
    {
      projectId: existingItem.projectId,
    },
  );
  return noStoreMutationJson({ success: true });
}
