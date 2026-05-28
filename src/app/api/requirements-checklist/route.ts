import { auth } from "@/lib/auth";
import { normalizeProjectRequirementEntriesForSections } from "@/config/checklist-templates";
import { Permissions } from "@/config/permissions";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import { invalidateProjectCache } from "@/lib/db-cache";
import {
  applyGiaRpmoEvaluationSignatories,
  createDefaultGiaRpmoEvaluationForm,
  GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS,
  parseProjectRequirementRemarksEnvelope,
  resolveGiaRpmoEvaluationSignatories,
  serializeProjectRequirementRemarksEnvelope,
} from "@/lib/gia-rpmo-evaluation-form";
import { canAccessProvince } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { getSystemSettingValues } from "@/lib/system-settings";
import { NextRequest } from "next/server";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeString } from "@/lib/sanitize";

const normalizeEntries = async (value: unknown) => {
  const sections = await getProjectRequirementSections();
  return JSON.stringify(
    normalizeProjectRequirementEntriesForSections(value, sections),
  );
};

const getEvaluationDefaults = async (project: {
  extensionRealignment?: string | null;
  utilizationRate?: number | null;
  amountLiquidated?: number | null;
  dostFunding?: number | null;
}) => {
  const values = await getSystemSettingValues([
    ...GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS,
  ]);
  return applyGiaRpmoEvaluationSignatories(
    createDefaultGiaRpmoEvaluationForm(project),
    resolveGiaRpmoEvaluationSignatories(values),
  );
};

const serializeRemarks = (
  notes: string | null | undefined,
  evaluationForm: unknown,
  defaults: ReturnType<typeof createDefaultGiaRpmoEvaluationForm>,
) => {
  if (evaluationForm === undefined) return notes || null;
  return serializeProjectRequirementRemarksEnvelope(
    notes,
    evaluationForm,
    defaults,
  );
};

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
    "Please sign in again before changing requirements checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  if (!body.projectId) {
    return noStoreMutationJson(
      { error: "Project is required" },
      { status: 400 },
    );
  }

  const project = await prisma.project.findUnique({
    where: { id: body.projectId, deleted: false } as any,
    select: {
      id: true,
      province: true,
      extensionRealignment: true,
      utilizationRate: true,
      amountLiquidated: true,
      dostFunding: true,
    },
  });
  if (!project)
    return noStoreMutationJson({ error: "Project not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, project.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage checklists outside your province" },
      { status: 403 },
    );
  }

  const defaults = await getEvaluationDefaults(project);
  const item = await prisma.projectRequirementChecklist.upsert({
    where: { projectId: body.projectId },
    create: {
      projectId: body.projectId,
      entries: await normalizeEntries(body.entries),
      remarks: serializeRemarks(
        sanitizeString(String(body.remarks ?? ""), 2000),
        body.evaluationForm,
        defaults,
      ),
    },
    update: {
      entries: await normalizeEntries(body.entries),
      remarks: serializeRemarks(
        sanitizeString(String(body.remarks ?? ""), 2000),
        body.evaluationForm,
        defaults,
      ),
    },
  });

  invalidateProjectCache(body.projectId);
  await logSensitiveMutation(
    req,
    session as any,
    "REQUIREMENTS_CHECKLIST_UPSERT",
    "project-requirement-checklist",
    item.id,
    {
      projectId: item.projectId,
    },
  );
  return noStoreMutationJson(item, { status: 201 });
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
    "Please sign in again before changing requirements checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  if (!body.id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.projectRequirementChecklist.findUnique({
    where: { id: body.id },
    include: {
      project: {
        select: {
          province: true,
          extensionRealignment: true,
          utilizationRate: true,
          amountLiquidated: true,
          dostFunding: true,
        },
      },
    },
  });
  if (!existing)
    return noStoreMutationJson(
      { error: "Checklist not found" },
      { status: 404 },
    );
  if (!canAccessProvince(session.user as any, existing.project.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage checklists outside your province" },
      { status: 403 },
    );
  }

  const defaults = await getEvaluationDefaults(existing.project);
  const currentRemarks = parseProjectRequirementRemarksEnvelope(
    existing.remarks,
    defaults,
  );
  const item = await prisma.projectRequirementChecklist.update({
    where: { id: body.id },
    data: {
      entries: await normalizeEntries(body.entries),
      remarks: serializeRemarks(
        sanitizeString(String(body.remarks ?? ""), 2000),
        body.evaluationForm ?? currentRemarks.evaluationForm,
        defaults,
      ),
    },
  });

  invalidateProjectCache(existing.projectId);
  await logSensitiveMutation(
    req,
    session as any,
    "REQUIREMENTS_CHECKLIST_UPDATE",
    "project-requirement-checklist",
    item.id,
    {
      projectId: item.projectId,
    },
  );
  return noStoreMutationJson(item);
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
    "Please sign in again before deleting requirements checklists.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.projectRequirementChecklist.findUnique({
    where: { id },
    include: { project: { select: { province: true } } },
  });
  if (!existing)
    return noStoreMutationJson(
      { error: "Checklist not found" },
      { status: 404 },
    );
  if (!canAccessProvince(session.user as any, existing.project.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage checklists outside your province" },
      { status: 403 },
    );
  }

  await prisma.projectRequirementChecklist.delete({ where: { id } });
  invalidateProjectCache(existing.projectId);
  await logSensitiveMutation(
    req,
    session as any,
    "REQUIREMENTS_CHECKLIST_DELETE",
    "project-requirement-checklist",
    id,
    {
      projectId: existing.projectId,
    },
  );
  return noStoreMutationJson({ success: true });
}
