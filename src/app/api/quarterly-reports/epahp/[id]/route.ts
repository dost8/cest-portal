import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeNullableReportText,
  normalizeNumericId,
  normalizePositiveInt,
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
    cboName,
    members,
    areaAddress,
    trainingTitle,
    amount,
    status,
    challenge,
    waysForward,
  } = body ?? {};

  const entry = await prisma.qrEpahpEntry.update({
    where: { id },
    data: {
      cboName: normalizeNullableReportText(cboName, 200),
      members: normalizePositiveInt(members),
      areaAddress: normalizeNullableReportText(areaAddress, 500),
      trainingTitle: normalizeNullableReportText(trainingTitle, 300),
      amount: normalizeNullableReportText(amount, 120) || "NA",
      status: normalizeNullableReportText(status, 120),
      challenge: normalizeNullableReportText(challenge, 1000),
      waysForward: normalizeNullableReportText(waysForward, 1000),
    },
  });

  invalidateQuarterlyReportCache("epahp");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_EPAHP_ENTRY_UPDATE",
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

  const entry = await prisma.qrEpahpEntry.findUnique({
    where: { id },
  });

  if (!entry) {
    return noStoreJson({ error: "Not found" }, { status: 404 });
  }

  await prisma.qrEpahpEntry.delete({ where: { id: entry.id } });

  const remaining = await prisma.qrEpahpEntry.findMany({
    where: { quarterId: entry.quarterId, programId: entry.programId },
    orderBy: { cboNumber: "asc" },
  });

  for (let i = 0; i < remaining.length; i++) {
    if (remaining[i].cboNumber !== i + 1) {
      await prisma.qrEpahpEntry.update({
        where: { id: remaining[i].id },
        data: { cboNumber: i + 1 },
      });
    }
  }

  invalidateQuarterlyReportCache("epahp");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_EPAHP_ENTRY_DELETE",
    "quarterly-report",
    id,
    {
      quarterId: entry.quarterId,
      programId: entry.programId,
    },
  );
  return noStoreJson({ deleted: true });
}
