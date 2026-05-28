import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  formatProjectExportDate,
  getProjectExportScope,
  PROJECT_EXPORT_PROVINCE_NAMES,
} from "@/lib/project-export-utils";
import { prisma } from "@/lib/prisma";

const LIFECYCLE_EXPORT_FILE_TTL = 5 * 60 * 1000;

function getLifecyclePhase(project: {
  projectStart: unknown;
  projectEnd: unknown;
  liquidationStatus: unknown;
}) {
  const now = new Date();
  const start = project.projectStart
    ? new Date(project.projectStart as Date)
    : null;
  const end = project.projectEnd ? new Date(project.projectEnd as Date) : null;

  if (!start) return "Planning";
  if (now < start) return "Upcoming";
  if (!end) return "In Progress";
  if (now <= end) return "Implementation";
  if (project.liquidationStatus === "LIQUIDATED") return "Completed";
  return "Pending Liquidation";
}

async function getLifecycleExportData(
  user: {
    id: string;
    role: string;
    province?: string;
    email?: string;
  },
  requestedProvinces?: string[],
  year?: number,
) {
  const scope = getProjectExportScope(user, requestedProvinces, year);

  return dbCache.get(
    `projectExport:lifecycle:${JSON.stringify({
      visibilityFilter: scope.visibilityFilter,
      requestedProvinces: scope.requestedProvinces,
      year: scope.year,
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
          status: true,
          projectStart: true,
          projectEnd: true,
          dateOfFundRelease: true,
          dateLiquidated: true,
          liquidationStatus: true,
          semestralDeadline: true,
          firstSemestralDeadline: true,
          secondSemestralDeadline: true,
          extensionRealignment: true,
          remarks: true,
        },
      });

      const rows = projects.map((project) => {
        const start = project.projectStart
          ? new Date(project.projectStart)
          : null;
        const end = project.projectEnd ? new Date(project.projectEnd) : null;
        return {
          cestCode: project.cestCode,
          title: project.title,
          province: project.province,
          provinceLabel:
            PROJECT_EXPORT_PROVINCE_NAMES[project.province] || project.province,
          year: project.year,
          status: project.status,
          projectStart: formatProjectExportDate(project.projectStart),
          projectEnd: formatProjectExportDate(project.projectEnd),
          duration:
            start && end
              ? Math.ceil(
                  (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
                )
              : "N/A",
          fundRelease: formatProjectExportDate(project.dateOfFundRelease),
          liquidationDate: formatProjectExportDate(project.dateLiquidated),
          liquidationStatus: String(project.liquidationStatus || "").replace(
            /_/g,
            " ",
          ),
          semestralDeadline: formatProjectExportDate(project.semestralDeadline),
          firstSemestral: project.firstSemestralDeadline || "",
          secondSemestral: project.secondSemestralDeadline || "",
          extension: project.extensionRealignment || "",
          phase: getLifecyclePhase(project),
          remarks: project.remarks || "",
        };
      });

      const summaryMap = new Map<
        string,
        {
          provinceLabel: string;
          planning: number;
          upcoming: number;
          implementation: number;
          pending: number;
          completed: number;
          total: number;
        }
      >();

      for (const row of rows) {
        const current = summaryMap.get(row.province) ?? {
          provinceLabel: row.provinceLabel,
          planning: 0,
          upcoming: 0,
          implementation: 0,
          pending: 0,
          completed: 0,
          total: 0,
        };
        current.total += 1;
        if (row.phase === "Planning") current.planning += 1;
        if (row.phase === "Upcoming") current.upcoming += 1;
        if (row.phase === "Implementation") current.implementation += 1;
        if (row.phase === "Pending Liquidation") current.pending += 1;
        if (row.phase === "Completed") current.completed += 1;
        summaryMap.set(row.province, current);
      }

      const summaryRows = Array.from(summaryMap.entries()).map(
        ([province, item]) => ({
          province,
          provinceLabel: item.provinceLabel,
          planning: item.planning,
          upcoming: item.upcoming,
          implementation: item.implementation,
          pending: item.pending,
          completed: item.completed,
          total: item.total,
        }),
      );

      return {
        rows,
        summaryRows,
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

  const { searchParams } = new URL(req.url);
  const requestedProvinces = getRequestedProvinces(searchParams);
  const parsedYear = searchParams.get("year")
    ? Number.parseInt(searchParams.get("year")!, 10)
    : undefined;
  const year =
    typeof parsedYear === "number" && !Number.isNaN(parsedYear)
      ? parsedYear
      : undefined;
  const { rows, summaryRows } = await getLifecycleExportData(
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
    `projectExport:file:lifecycle:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(
        sanitizeSheetName("Project Lifecycle"),
      );
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "Current Status", key: "status", width: 14 },
        { header: "Project Start", key: "projectStart", width: 14 },
        { header: "Project End", key: "projectEnd", width: 14 },
        { header: "Duration (Days)", key: "duration", width: 14 },
        { header: "Fund Release Date", key: "fundRelease", width: 16 },
        { header: "Liquidation Date", key: "liquidationDate", width: 16 },
        { header: "Liquidation Status", key: "liquidationStatus", width: 20 },
        { header: "Semestral Deadline", key: "semestralDeadline", width: 18 },
        { header: "1st Semestral Report", key: "firstSemestral", width: 20 },
        { header: "2nd Semestral Report", key: "secondSemestral", width: 20 },
        { header: "Extension/Realignment", key: "extension", width: 30 },
        { header: "Lifecycle Phase", key: "phase", width: 16 },
        { header: "Remarks", key: "remarks", width: 30 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };

      sheet.addRows(
        rows.map((row) => ({
          cestCode: row.cestCode,
          title: row.title,
          province: row.provinceLabel,
          year: row.year,
          status: row.status,
          projectStart: row.projectStart,
          projectEnd: row.projectEnd,
          duration: row.duration,
          fundRelease: row.fundRelease,
          liquidationDate: row.liquidationDate,
          liquidationStatus: row.liquidationStatus,
          semestralDeadline: row.semestralDeadline,
          firstSemestral: row.firstSemestral,
          secondSemestral: row.secondSemestral,
          extension: row.extension,
          phase: row.phase,
          remarks: row.remarks,
        })),
      );

      const summarySheet = workbook.addWorksheet(
        sanitizeSheetName("Lifecycle Summary"),
      );
      summarySheet.columns = [
        { header: "Province", key: "province", width: 20 },
        { header: "Planning", key: "planning", width: 12 },
        { header: "Upcoming", key: "upcoming", width: 12 },
        { header: "Implementation", key: "implementation", width: 14 },
        { header: "Pending Liquidation", key: "pending", width: 18 },
        { header: "Completed", key: "completed", width: 12 },
        { header: "Total Projects", key: "total", width: 14 },
      ];

      const sHeaderRow = summarySheet.getRow(1);
      sHeaderRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      sHeaderRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };

      summarySheet.addRows(
        summaryRows.map((summary) => ({
          province: summary.provinceLabel,
          planning: summary.planning,
          upcoming: summary.upcoming,
          implementation: summary.implementation,
          pending: summary.pending,
          completed: summary.completed,
          total: summary.total,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    LIFECYCLE_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "project-lifecycle-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `project-lifecycle-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
