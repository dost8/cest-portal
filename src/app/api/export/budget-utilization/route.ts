import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import { getBudgetUtilizationExportData } from "@/lib/project-export-data";

const BUDGET_UTILIZATION_EXPORT_FILE_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.BUDGET_VIEW,
    Permissions.FUND_UTIL_VIEW,
    Permissions.PROJECT_LIQUIDATION_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const requestedProvinces = getRequestedProvinces(searchParams);
  const parsedYear = searchParams.get("year")
    ? Number.parseInt(searchParams.get("year")!, 10)
    : undefined;
  const year =
    typeof parsedYear === "number" && !Number.isNaN(parsedYear)
      ? parsedYear
      : undefined;
  const { rows, summaryRows } = await getBudgetUtilizationExportData(
    {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    requestedProvinces,
    year,
  );
  const exportKey = JSON.stringify({
    role: session.user.role ?? null,
    province: session.user.province ?? null,
    requestedProvinces,
    year: year ?? null,
  });

  const buffer = await dbCache.get(
    `projectExport:file:budgetUtilization:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(
        sanitizeSheetName("Budget Utilization"),
      );
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "DOST Funding", key: "dostFunding", width: 18 },
        { header: "Counterpart Funding", key: "counterpartFunding", width: 18 },
        { header: "Total Funding", key: "totalFunding", width: 16 },
        { header: "Amount Disbursed", key: "amountDisbursed", width: 16 },
        { header: "Internally Managed", key: "internallyManaged", width: 18 },
        { header: "Amount Liquidated", key: "amountLiquidated", width: 16 },
        { header: "Unexpended Budget", key: "unexpendedBudget", width: 16 },
        { header: "Utilization Rate", key: "utilizationRate", width: 14 },
        { header: "Liquidation Rate", key: "liquidationRate", width: 14 },
        { header: "Fund Release Date", key: "fundReleaseDate", width: 16 },
        { header: "Liquidation Date", key: "liquidationDate", width: 16 },
        { header: "Utilization Status", key: "utilizationStatus", width: 18 },
        { header: "Liquidation Status", key: "liquidationStatus", width: 20 },
        { header: "Budget Efficiency", key: "budgetEfficiency", width: 14 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      formatMoneyColumns(sheet, [
        "dostFunding",
        "counterpartFunding",
        "totalFunding",
        "amountDisbursed",
        "amountLiquidated",
        "unexpendedBudget",
      ]);

      sheet.addRows(
        rows.map((row) => ({
          cestCode: row.cestCode,
          title: row.title,
          province: row.provinceLabel,
          year: row.year,
          dostFunding: row.dostFunding,
          counterpartFunding: row.counterpartFunding,
          totalFunding: row.totalFunding,
          amountDisbursed: row.amountDisbursed,
          internallyManaged: row.internallyManaged,
          amountLiquidated: row.amountLiquidated,
          unexpendedBudget: row.unexpendedBudget,
          utilizationRate: `${row.utilizationRate}%`,
          liquidationRate: `${row.liquidationRate}%`,
          fundReleaseDate: row.fundReleaseDate,
          liquidationDate: row.liquidationDate,
          utilizationStatus: row.utilizationStatus,
          liquidationStatus: row.liquidationStatus,
          budgetEfficiency: row.budgetEfficiency,
        })),
      );

      const summarySheet = workbook.addWorksheet(
        sanitizeSheetName("Budget Summary"),
      );
      summarySheet.columns = [
        { header: "Province", key: "province", width: 20 },
        { header: "Total DOST Funding", key: "totalDost", width: 18 },
        { header: "Total Liquidated", key: "totalLiquidated", width: 18 },
        { header: "Avg Utilization Rate", key: "avgUtilization", width: 18 },
        {
          header: "High Efficiency Projects",
          key: "highEfficiency",
          width: 20,
        },
        {
          header: "Medium Efficiency Projects",
          key: "mediumEfficiency",
          width: 22,
        },
        { header: "Low Efficiency Projects", key: "lowEfficiency", width: 20 },
        { header: "Total Projects", key: "total", width: 14 },
      ];

      const sHeaderRow = summarySheet.getRow(1);
      sHeaderRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      sHeaderRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      formatMoneyColumns(summarySheet, ["totalDost", "totalLiquidated"]);

      summarySheet.addRows(
        summaryRows.map((summary) => ({
          province: summary.provinceLabel,
          totalDost: summary.totalDost,
          totalLiquidated: summary.totalLiquidated,
          avgUtilization: `${summary.avgUtilization}%`,
          highEfficiency: summary.highEfficiency,
          mediumEfficiency: summary.mediumEfficiency,
          lowEfficiency: summary.lowEfficiency,
          total: summary.total,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    BUDGET_UTILIZATION_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "budget-utilization-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `budget-utilization-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
