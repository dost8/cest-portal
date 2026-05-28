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
  if (!id) return noStoreJson({ error: "Invalid program id" }, { status: 400 });

  const body = await req.json().catch(() => null);
  const demandClusterProgram = normalizeRequiredReportText(
    body?.demandClusterProgram,
    300,
  );
  const targetDescription = normalizeRequiredReportText(
    body?.targetDescription,
    500,
  );

  if (!demandClusterProgram || !targetDescription) {
    return noStoreJson(
      { error: "Program name and target description are required" },
      { status: 400 },
    );
  }

  const program = await prisma.qrEpahpProgram.update({
    where: { id },
    data: {
      demandClusterProgram,
      targetDescription,
    },
  });

  invalidateQuarterlyReportCache("epahp");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_EPAHP_PROGRAM_UPDATE",
    "quarterly-report",
    id,
  );
  return noStoreJson(program);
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
  if (!id) return noStoreJson({ error: "Invalid program id" }, { status: 400 });

  const program = await prisma.qrEpahpProgram.findUnique({
    where: { id },
    include: { _count: { select: { entries: true } } },
  });

  if (!program) {
    return noStoreJson({ error: "Program not found" }, { status: 404 });
  }

  if (program._count.entries > 0) {
    return noStoreJson(
      { error: "Cannot delete a program with saved CBO entries" },
      { status: 409 },
    );
  }

  await prisma.qrEpahpProgram.delete({ where: { id } });
  invalidateQuarterlyReportCache("epahp");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_EPAHP_PROGRAM_DELETE",
    "quarterly-report",
    id,
  );
  return noStoreJson({ deleted: true });
}
