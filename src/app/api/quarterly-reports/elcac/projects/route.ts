import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { Permissions } from "@/config/permissions";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";

export async function POST(req: NextRequest) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const body = await req.json().catch(() => null);
  const papName = normalizeRequiredReportText(body?.papName, 300);

  if (!papName) {
    return noStoreJson({ error: "papName is required" }, { status: 400 });
  }

  const existing = await prisma.qrElcacProject.findUnique({
    where: { papName },
  });

  if (existing) {
    return noStoreJson({ error: "Project already exists" }, { status: 409 });
  }

  const project = await prisma.qrElcacProject.create({
    data: { papName },
  });

  invalidateQuarterlyReportCache("elcac");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_ELCAC_PROJECT_CREATE",
    "quarterly-report",
    project.id,
  );

  return noStoreJson(project);
}
