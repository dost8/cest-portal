import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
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

  try {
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

    const program = await prisma.qrEpahpProgram.create({
      data: {
        demandClusterProgram,
        targetDescription,
      },
    });

    invalidateQuarterlyReportCache("epahp");
    await logQuarterlyReportMutation(
      req,
      access.session,
      "QUARTERLY_EPAHP_PROGRAM_CREATE",
      "quarterly-report",
      program.id,
    );

    return noStoreJson(program);
  } catch {
    return noStoreJson({ error: "Failed to create program" }, { status: 500 });
  }
}
