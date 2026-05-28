import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  csvCell,
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  formatProjectExportDate,
  getProjectExportScope,
  PROJECT_EXPORT_PROVINCE_NAMES,
  toProjectExportNumber,
} from "@/lib/project-export-utils";
import { prisma } from "@/lib/prisma";

const LIQUIDATION_EXPORT_FILE_TTL = 5 * 60 * 1000;

async function getLiquidationExportData(
  user: {
    id: string;
    role: string;
    province?: string;
    email?: string;
  },
  requestedProvinces?: string[],
  year?: number,
  search?: string,
) {
  const extraWhere = search
    ? {
        OR: [
          { cestCode: { contains: search, mode: "insensitive" } },
          { title: { contains: search, mode: "insensitive" } },
        ],
      }
    : undefined;
  const scope = getProjectExportScope(
    user,
    requestedProvinces,
    year,
    extraWhere,
  );

  return dbCache.get(
    `projectExport:liquidation:${JSON.stringify({
      visibilityFilter: scope.visibilityFilter,
      requestedProvinces: scope.requestedProvinces,
      year: scope.year,
      search: search ?? null,
    })}`,
    async () => {
      const projects = await prisma.project.findMany({
        where: scope.where as any,
        orderBy: [{ province: "asc" }, { year: "desc" }, { cestCode: "asc" }],
        select: {
          cestCode: true,
          title: true,
          province: true,
          year: true,
          dostFunding: true,
          amountLiquidated: true,
          dateLiquidated: true,
          liquidationStatus: true,
          liquidationDueDate: true,
          unexpendedBudget: true,
          utilizationOfFundsStatus: true,
        },
      });

      return projects.map((project) => ({
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        provinceLabel:
          PROJECT_EXPORT_PROVINCE_NAMES[project.province] || project.province,
        year: project.year,
        dostFunding: toProjectExportNumber(project.dostFunding),
        amountLiquidated:
          project.amountLiquidated == null
            ? null
            : Number(project.amountLiquidated),
        dateLiquidated: formatProjectExportDate(project.dateLiquidated),
        liquidationStatus: String(project.liquidationStatus || "").replace(
          /_/g,
          " ",
        ),
        liquidationDueDate: formatProjectExportDate(project.liquidationDueDate),
        unexpendedBudget:
          project.unexpendedBudget == null
            ? null
            : Number(project.unexpendedBudget),
        utilizationStatus: project.utilizationOfFundsStatus || "",
      }));
    },
    5 * 60 * 1000,
  );
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.PROJECT_LIQUIDATION_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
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
  const search = searchParams.get("search") || undefined;
  const rows = await getLiquidationExportData(
    {
      id: session.user.id,
      role: session.user.role as any,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    requestedProvinces,
    year,
    search,
  );

  const format = searchParams.get("format") || "xlsx";
  const exportKey = JSON.stringify({
    role: session.user.role ?? null,
    province: session.user.province ?? null,
    requestedProvinces,
    year: year ?? null,
    search: search ?? null,
  });

  if (format === "csv") {
    const headers = [
      "CEST Code",
      "Project Title",
      "Province",
      "Year",
      "DOST Funding",
      "Amount Liquidated",
      "Date Liquidated",
      "Liquidation Status",
      "Liquidation Due Date",
      "Unexpended Budget",
      "Utilization Status",
    ];
    const csvRows = rows.map((row) => [
      csvCell(row.cestCode),
      csvCell(row.title),
      csvCell(row.provinceLabel),
      csvCell(row.year),
      csvCell(row.dostFunding),
      csvCell(row.amountLiquidated ?? ""),
      csvCell(row.dateLiquidated),
      csvCell(row.liquidationStatus),
      csvCell(row.liquidationDueDate),
      csvCell(row.unexpendedBudget ?? ""),
      csvCell(row.utilizationStatus),
    ]);
    const csv = await dbCache.get(
      `projectExport:file:liquidation:csv:${exportKey}`,
      async () =>
        [headers.join(","), ...csvRows.map((row) => row.join(","))].join("\n"),
      LIQUIDATION_EXPORT_FILE_TTL,
    );
    await logDataExport(req, session.user as any, "liquidation-csv", {
      requestedProvinces: requestedProvinces ?? null,
      year: year ?? null,
      rowCount: rows.length,
    });
    return new NextResponse(csv, {
      headers: exportHeaders(
        "text/csv",
        `liquidation-report-${new Date().toISOString().split("T")[0]}.csv`,
      ),
    });
  }

  const buffer = await dbCache.get(
    `projectExport:file:liquidation:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(
        sanitizeSheetName("Liquidation Status"),
      );
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "DOST Funding", key: "dostFunding", width: 18 },
        { header: "Amount Liquidated", key: "amountLiquidated", width: 18 },
        { header: "Date Liquidated", key: "dateLiquidated", width: 16 },
        { header: "Liquidation Status", key: "liquidationStatus", width: 22 },
        {
          header: "Liquidation Due Date",
          key: "liquidationDueDate",
          width: 18,
        },
        { header: "Unexpended Budget", key: "unexpendedBudget", width: 18 },
        { header: "Utilization Status", key: "utilizationStatus", width: 18 },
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
          amountLiquidated: row.amountLiquidated,
          dateLiquidated: row.dateLiquidated,
          liquidationStatus: row.liquidationStatus,
          liquidationDueDate: row.liquidationDueDate,
          unexpendedBudget: row.unexpendedBudget,
          utilizationStatus: row.utilizationStatus,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    LIQUIDATION_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "liquidation-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `liquidation-report-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
