import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { EXCEL_MONEY_FORMAT, sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  getProjectExportScope,
  PROJECT_EXPORT_PROVINCE_NAMES,
  toProjectExportNumber,
} from "@/lib/project-export-utils";
import { prisma } from "@/lib/prisma";

const CEST_SUMMARY_EXPORT_FILE_TTL = 5 * 60 * 1000;

interface CestSummaryTotals {
  count: number;
  dost: number;
  counterpart: number;
  utilized: number;
  unexpended: number;
  total: number;
}

function createEmptyTotals(): CestSummaryTotals {
  return {
    count: 0,
    dost: 0,
    counterpart: 0,
    utilized: 0,
    unexpended: 0,
    total: 0,
  };
}

async function getCestSummaryExportData(
  user: {
    id: string;
    role: string;
    province?: string;
    email?: string;
  },
  requestedProvinces?: string[],
) {
  const scope = getProjectExportScope(user, requestedProvinces);

  return dbCache.get(
    `projectExport:cestSummary:${JSON.stringify({
      visibilityFilter: scope.visibilityFilter,
      requestedProvinces: scope.requestedProvinces,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: scope.where as any,
        select: {
          province: true,
          year: true,
          dostFunding: true,
          counterpartFunding: true,
          amountLiquidated: true,
          unexpendedBudget: true,
          totalFunding: true,
        },
      });

      const years = Array.from(
        new Set(projects.map((project) => project.year)),
      ).sort((a, b) => a - b);
      const provinceCodes = Object.keys(PROJECT_EXPORT_PROVINCE_NAMES);
      const matrix: Record<string, Record<number, CestSummaryTotals>> = {};

      for (const province of provinceCodes) {
        matrix[province] = {};
        for (const year of years) {
          matrix[province][year] = createEmptyTotals();
        }
      }

      for (const project of projects) {
        const bucket = matrix[project.province]?.[project.year];
        if (!bucket) continue;

        bucket.count += 1;
        bucket.dost += toProjectExportNumber(project.dostFunding);
        bucket.counterpart += toProjectExportNumber(project.counterpartFunding);
        bucket.utilized += toProjectExportNumber(project.amountLiquidated);
        bucket.unexpended += toProjectExportNumber(project.unexpendedBudget);
        bucket.total += toProjectExportNumber(project.totalFunding);
      }

      const provinceRows = provinceCodes.map((province) => {
        const values: (string | number)[] = [
          PROJECT_EXPORT_PROVINCE_NAMES[province],
        ];
        const grand = createEmptyTotals();

        for (const year of years) {
          const totals = matrix[province][year];
          values.push(
            totals.count,
            totals.dost,
            totals.counterpart,
            totals.total,
            totals.utilized,
            totals.unexpended,
          );
          grand.count += totals.count;
          grand.dost += totals.dost;
          grand.counterpart += totals.counterpart;
          grand.total += totals.total;
          grand.utilized += totals.utilized;
          grand.unexpended += totals.unexpended;
        }

        values.push(
          grand.count,
          grand.dost,
          grand.counterpart,
          grand.total,
          grand.utilized,
          grand.unexpended,
        );

        return values;
      });

      const totalRow: (string | number)[] = ["TOTAL"];
      const grand = createEmptyTotals();
      for (const year of years) {
        const totals = createEmptyTotals();
        for (const province of provinceCodes) {
          const bucket = matrix[province][year];
          totals.count += bucket.count;
          totals.dost += bucket.dost;
          totals.counterpart += bucket.counterpart;
          totals.total += bucket.total;
          totals.utilized += bucket.utilized;
          totals.unexpended += bucket.unexpended;
        }

        totalRow.push(
          totals.count,
          totals.dost,
          totals.counterpart,
          totals.total,
          totals.utilized,
          totals.unexpended,
        );
        grand.count += totals.count;
        grand.dost += totals.dost;
        grand.counterpart += totals.counterpart;
        grand.total += totals.total;
        grand.utilized += totals.utilized;
        grand.unexpended += totals.unexpended;
      }

      totalRow.push(
        grand.count,
        grand.dost,
        grand.counterpart,
        grand.total,
        grand.utilized,
        grand.unexpended,
      );

      return {
        years,
        provinceRows,
        totalRow,
      };
    },
    5 * 60 * 1000,
  );
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.REPORT_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_LIQUIDATION_VIEW,
  ]);
  if (forbidden) return forbidden;

  const requestedProvinces = getRequestedProvinces(
    new URL(req.url).searchParams,
  );
  const { years, provinceRows, totalRow } = await getCestSummaryExportData(
    {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    requestedProvinces,
  );
  const exportKey = JSON.stringify({
    role: session.user.role ?? null,
    province: session.user.province ?? null,
    requestedProvinces,
  });

  const buffer = await dbCache.get(
    `projectExport:file:cestSummary:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet(sanitizeSheetName("CEST Summary"));

      const headerRow1 = ["Province"];
      const headerRow2 = [""];
      for (const yr of years) {
        headerRow1.push(String(yr), "", "", "", "", "");
        headerRow2.push(
          "Projects",
          "DOST Invested",
          "Counterpart",
          "Total Funding",
          "Actual Utilized",
          "Unexpended",
        );
      }
      headerRow1.push("Grand Total", "", "", "", "", "");
      headerRow2.push(
        "Projects",
        "DOST Invested",
        "Counterpart",
        "Total Funding",
        "Actual Utilized",
        "Unexpended",
      );

      const r1 = sheet.addRow(headerRow1);
      r1.font = { bold: true, color: { argb: "FFFFFFFF" } };
      r1.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      r1.alignment = { horizontal: "center" };

      for (let i = 0; i < years.length; i++) {
        const startCol = 2 + i * 6;
        sheet.mergeCells(1, startCol, 1, startCol + 5);
      }
      const gtStart = 2 + years.length * 6;
      sheet.mergeCells(1, gtStart, 1, gtStart + 5);

      const r2 = sheet.addRow(headerRow2);
      r2.font = { bold: true };
      r2.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFD1D5DB" },
      };

      sheet.addRows(provinceRows);

      const tRow = sheet.addRow(totalRow);
      tRow.font = { bold: true };
      tRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFFF3CD" },
      };

      sheet.getColumn(1).width = 20;
      for (let i = 2; i <= 1 + (years.length + 1) * 6; i++) {
        const col = sheet.getColumn(i);
        col.width = 16;
        if ((i - 2) % 6 !== 0) {
          col.numFmt = EXCEL_MONEY_FORMAT;
        }
      }

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    CEST_SUMMARY_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "cest-summary-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    yearCount: years.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `CEST-Summary-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
