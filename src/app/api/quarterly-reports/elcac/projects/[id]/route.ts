import { NextRequest } from "next/server";
import { Permissions } from "@/config/permissions";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

export async function PUT(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const params = await props.params;
  const id = normalizeNumericId(params.id);
  if (!id) return noStoreJson({ error: "Invalid project id" }, { status: 400 });

  const body = await req.json().catch(() => null);
  const papName = normalizeRequiredReportText(body?.papName, 300);
  if (!papName) {
    return noStoreJson({ error: "papName is required" }, { status: 400 });
  }

  const existing = await prisma.qrElcacProject.findFirst({
    where: {
      papName,
      NOT: { id },
    },
    select: { id: true },
  });

  if (existing) {
    return noStoreJson({ error: "Project already exists" }, { status: 409 });
  }

  const project = await prisma.qrElcacProject.update({
    where: { id },
    data: { papName },
  });

  invalidateQuarterlyReportCache("elcac");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_PROJECT_UPDATE",
    "quarterly-report",
    id,
  );
  return noStoreJson(project);
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const params = await props.params;
  const id = normalizeNumericId(params.id);
  if (!id) return noStoreJson({ error: "Invalid project id" }, { status: 400 });

  const project = await prisma.qrElcacProject.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          lgeEntries: true,
          prlecEntries: true,
        },
      },
    },
  });

  if (!project) {
    return noStoreJson({ error: "Project not found" }, { status: 404 });
  }

  if (project._count.lgeEntries > 0 || project._count.prlecEntries > 0) {
    return noStoreJson(
      { error: "Cannot delete a project with saved LGE or PRLEC entries" },
      { status: 409 },
    );
  }

  await prisma.qrElcacProject.delete({ where: { id } });
  invalidateQuarterlyReportCache("elcac");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_PROJECT_DELETE",
    "quarterly-report",
    id,
  );
  return noStoreJson({ deleted: true });
}
