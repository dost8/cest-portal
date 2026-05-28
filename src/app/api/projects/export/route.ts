import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { EXCEL_MONEY_FORMAT, sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getScopedProvince } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  csvCell,
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import { getCompactProjectExportData } from "@/lib/project-export-data";

const HEADERS = [
  "Province",
  "CEST Code",
  "Project Title",
  "Year",
  "Implementing Agency",
  "Project Leader",
  "Secondary Implementing Agency",
  "Secondary Project Leader",
  "Status",
  "Start Date",
  "End Date",
  "DOST Funding (PHP)",
  "Total Funding (PHP)",
  "Amount Disbursed (PHP)",
  "Individual Beneficiaries",
  "CEST Entry Points",
  "Technologies Deployed",
];

const PROJECT_EXPORT_FILE_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.PROJECT_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
    Permissions.PROJECT_TECHNOLOGY_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "xlsx";
  const ids = searchParams.getAll("ids");
  const province = searchParams.get("province")?.trim();
  const year = searchParams.get("year")
    ? parseInt(searchParams.get("year")!, 10)
    : undefined;
  const scopedProvince = getScopedProvince(session.user as any);

  if (scopedProvince && province && province !== scopedProvince) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const requestedProvinces =
    province && province !== "all" ? [province] : undefined;

  const projects = await getCompactProjectExportData(
    {
      id: session.user.id,
      role: session.user.role,
      province: session.user.province ?? undefined,
      email: session.user.email ?? undefined,
    },
    {
      ids: ids.length > 0 ? ids : undefined,
      requestedProvinces,
      year,
    },
  );

  if (format === "csv") {
    const rows = [HEADERS.map(csvCell).join(",")];
    for (const project of projects) {
      rows.push(
        [
          csvCell(project.province),
          csvCell(project.cestCode),
          csvCell(project.title),
          csvCell(project.year),
          csvCell(project.implementingAgency),
          csvCell(project.projectLeader),
          csvCell(project.secondaryImplementingAgency),
          csvCell(project.secondaryProjectLeader),
          csvCell(project.status),
          csvCell(project.projectStart),
          csvCell(project.projectEnd),
          csvCell(project.dostFunding),
          csvCell(project.totalFunding),
          csvCell(project.amountDisbursed),
          csvCell(project.noOfIndividualBeneficiaries),
          csvCell(project.cestEntryPoints.join("; ")),
          csvCell(project.technologyDeployed.join("; ")),
        ].join(","),
      );
    }

    await logDataExport(req, session.user as any, "projects-compact-csv", {
      ids: ids.length,
      requestedProvinces: requestedProvinces ?? null,
      year: year ?? null,
      rowCount: projects.length,
    });

    return new NextResponse(rows.join("\n"), {
      headers: exportHeaders("text/csv", "projects-export.csv"),
    });
  }

  const buffer = await dbCache.get(
    `projectExport:file:compact:xlsx:${JSON.stringify({
      viewerId: session.user.id,
      viewerRole: session.user.role,
      viewerProvince: session.user.province ?? null,
      viewerEmail: session.user.email ?? null,
      ids: ids,
      requestedProvinces: requestedProvinces ?? [],
      year: year ?? null,
    })}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(sanitizeSheetName("Projects Export"));

      const headerRow = sheet.addRow(HEADERS);
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF00A4F0" },
        };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      });

      sheet.addRows(
        projects.map((project) => [
          project.province,
          project.cestCode,
          project.title,
          project.year,
          project.implementingAgency,
          project.projectLeader,
          project.secondaryImplementingAgency,
          project.secondaryProjectLeader,
          project.status,
          project.projectStart,
          project.projectEnd,
          project.dostFunding,
          project.totalFunding,
          project.amountDisbursed,
          project.noOfIndividualBeneficiaries,
          project.cestEntryPoints.join("; "),
          project.technologyDeployed.join("; "),
        ]),
      );

      [12, 13, 14].forEach((column) => {
        sheet.getColumn(column).numFmt = EXCEL_MONEY_FORMAT;
      });

      sheet.columns.forEach((column) => {
        let maxLen = 12;
        column.eachCell?.({ includeEmpty: false }, (cell) => {
          const len = String(cell.value || "").length;
          if (len > maxLen) maxLen = Math.min(len, 50);
        });
        column.width = maxLen + 2;
      });

      const output = await workbook.xlsx.writeBuffer();
      return Buffer.from(output as ArrayBuffer);
    },
    PROJECT_EXPORT_FILE_TTL,
  );

  await logDataExport(req, session.user as any, "projects-compact-xlsx", {
    ids: ids.length,
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: projects.length,
  });

  return new NextResponse(buffer as BodyInit, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "projects-export.xlsx",
    ),
  });
}
