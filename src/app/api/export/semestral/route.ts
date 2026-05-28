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

const SEMESTRAL_EXPORT_FILE_TTL = 5 * 60 * 1000;

async function getSemestralExportData(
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
    `projectExport:semestral:${JSON.stringify({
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
          semestralDeadline: true,
          firstSemestralDeadline: true,
          secondSemestralDeadline: true,
        },
      });

      const rows = projects.map((project) => {
        const first = String(
          project.firstSemestralDeadline || "",
        ).toLowerCase();
        const second = String(
          project.secondSemestralDeadline || "",
        ).toLowerCase();

        const firstComplied =
          first.includes("complied") || first.includes("submitted")
            ? "Yes"
            : first === "no submission"
              ? "No"
              : first
                ? "Pending"
                : "N/A";
        const secondComplied =
          second.includes("complied") || second.includes("submitted")
            ? "Yes"
            : second === "no submission"
              ? "No"
              : second
                ? "Pending"
                : "N/A";

        return {
          cestCode: project.cestCode,
          title: project.title,
          province: project.province,
          provinceLabel:
            PROJECT_EXPORT_PROVINCE_NAMES[project.province] || project.province,
          year: project.year,
          status: project.status,
          deadline: formatProjectExportDate(project.semestralDeadline),
          firstSem: project.firstSemestralDeadline || "",
          secondSem: project.secondSemestralDeadline || "",
          firstComplied,
          secondComplied,
        };
      });

      const summaryMap = new Map<
        string,
        {
          provinceLabel: string;
          total: number;
          firstComplied: number;
          secondComplied: number;
        }
      >();

      for (const row of rows) {
        const current = summaryMap.get(row.province) ?? {
          provinceLabel: row.provinceLabel,
          total: 0,
          firstComplied: 0,
          secondComplied: 0,
        };

        current.total += 1;
        current.firstComplied += row.firstComplied === "Yes" ? 1 : 0;
        current.secondComplied += row.secondComplied === "Yes" ? 1 : 0;
        summaryMap.set(row.province, current);
      }

      const summaryRows = Array.from(summaryMap.entries()).map(
        ([province, item]) => ({
          province,
          provinceLabel: item.provinceLabel,
          total: item.total,
          firstComplied: item.firstComplied,
          firstRate:
            item.total > 0
              ? `${Math.round((item.firstComplied / item.total) * 100)}%`
              : "N/A",
          secondComplied: item.secondComplied,
          secondRate:
            item.total > 0
              ? `${Math.round((item.secondComplied / item.total) * 100)}%`
              : "N/A",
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
  const { rows, summaryRows } = await getSemestralExportData(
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
    `projectExport:file:semestral:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(
        sanitizeSheetName("Semestral Compliance"),
      );
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "Project Status", key: "status", width: 14 },
        { header: "Semestral Deadline", key: "deadline", width: 18 },
        { header: "1st Semestral Report", key: "firstSem", width: 20 },
        { header: "2nd Semestral Report", key: "secondSem", width: 20 },
        { header: "1st Sem Complied", key: "firstComplied", width: 14 },
        { header: "2nd Sem Complied", key: "secondComplied", width: 14 },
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
          deadline: row.deadline,
          firstSem: row.firstSem,
          secondSem: row.secondSem,
          firstComplied: row.firstComplied,
          secondComplied: row.secondComplied,
        })),
      );

      const summarySheet = workbook.addWorksheet(
        sanitizeSheetName("Summary by Province"),
      );
      summarySheet.columns = [
        { header: "Province", key: "province", width: 20 },
        { header: "Total Projects", key: "total", width: 14 },
        { header: "1st Sem Complied", key: "firstComplied", width: 16 },
        { header: "1st Sem Rate", key: "firstRate", width: 12 },
        { header: "2nd Sem Complied", key: "secondComplied", width: 16 },
        { header: "2nd Sem Rate", key: "secondRate", width: 12 },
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
          total: summary.total,
          firstComplied: summary.firstComplied,
          firstRate: summary.firstRate,
          secondComplied: summary.secondComplied,
          secondRate: summary.secondRate,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    SEMESTRAL_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "semestral-compliance-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `semestral-compliance-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
