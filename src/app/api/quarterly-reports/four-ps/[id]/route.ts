import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeNumericId,
  normalizePositiveInt,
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
  if (!id) return noStoreJson({ error: "Invalid entry id" }, { status: 400 });

  const body = await req.json().catch(() => null);
  const {
    agency,
    program,
    interventionType,
    location,
    dateConducted,
    beneficiariesServed,
    graduatingExitedServed,
  } = body ?? {};
  const payload = {
    agency: normalizeRequiredReportText(agency, 200),
    program: normalizeRequiredReportText(program, 300),
    interventionType: normalizeRequiredReportText(interventionType, 200),
    location: normalizeRequiredReportText(location, 300),
    dateConducted: normalizeRequiredReportText(dateConducted, 120),
    beneficiariesServed: normalizePositiveInt(beneficiariesServed),
    graduatingExitedServed:
      graduatingExitedServed != null
        ? normalizePositiveInt(graduatingExitedServed)
        : null,
  };

  const entry = await prisma.qrFourPsEntry.update({
    where: { id },
    data: payload,
  });

  invalidateQuarterlyReportCache("fourPs");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_ENTRY_UPDATE",
    "quarterly-report",
    id,
  );

  return noStoreJson(entry);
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
  if (!id) return noStoreJson({ error: "Invalid entry id" }, { status: 400 });

  await prisma.qrFourPsEntry.delete({ where: { id } });
  invalidateQuarterlyReportCache("fourPs");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_ENTRY_DELETE",
    "quarterly-report",
    id,
  );
  return noStoreJson({ deleted: true });
}
