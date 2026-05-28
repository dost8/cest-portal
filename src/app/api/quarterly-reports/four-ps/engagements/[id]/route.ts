import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeNullableReportText,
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
  if (!id)
    return noStoreJson({ error: "Invalid engagement id" }, { status: 400 });

  const body = await req.json().catch(() => null);
  const { activityName, objectiveDateVenue, issuesConcerns, actionsTaken } =
    body ?? {};
  const normalizedActivityName = normalizeRequiredReportText(activityName, 300);
  if (!normalizedActivityName) {
    return noStoreJson({ error: "activityName is required" }, { status: 400 });
  }

  const engagement = await prisma.qrFourPsEngagement.update({
    where: { id },
    data: {
      activityName: normalizedActivityName,
      objectiveDateVenue: normalizeNullableReportText(objectiveDateVenue, 500),
      issuesConcerns: normalizeNullableReportText(issuesConcerns, 1000),
      actionsTaken: normalizeNullableReportText(actionsTaken, 1000),
    },
  });

  invalidateQuarterlyReportCache("fourPs");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_ENGAGEMENT_UPDATE",
    "quarterly-report",
    id,
  );

  return noStoreJson(engagement);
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
  if (!id)
    return noStoreJson({ error: "Invalid engagement id" }, { status: 400 });

  await prisma.qrFourPsEngagement.delete({ where: { id } });
  invalidateQuarterlyReportCache("fourPs");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_FOUR_PS_ENGAGEMENT_DELETE",
    "quarterly-report",
    id,
  );
  return noStoreJson({ deleted: true });
}
