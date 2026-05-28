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
  getProjectExportScope,
  PROJECT_EXPORT_PROVINCE_NAMES,
} from "@/lib/project-export-utils";
import { prisma } from "@/lib/prisma";

const ENTRY_POINTS_EXPORT_FILE_TTL = 5 * 60 * 1000;

async function getEntryPointExportData(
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
    `projectExport:entryPoints:${JSON.stringify({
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
          cestHealth: true,
          cestEconomic: true,
          cestDrrm: true,
          cestEnvironmental: true,
          cestHrd: true,
          noOfTechnologiesDeployed: true,
          specificTechDeployed: true,
          trainingToBeConducted: true,
        },
      });

      const rows = projects.map((project) => ({
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        provinceLabel:
          PROJECT_EXPORT_PROVINCE_NAMES[project.province] || project.province,
        year: project.year,
        health: project.cestHealth ? "Yes" : "No",
        economic: project.cestEconomic ? "Yes" : "No",
        drrm: project.cestDrrm ? "Yes" : "No",
        environmental: project.cestEnvironmental ? "Yes" : "No",
        hrd: project.cestHrd ? "Yes" : "No",
        techCount:
          project.noOfTechnologiesDeployed == null
            ? null
            : Number(project.noOfTechnologiesDeployed),
        specificTech: project.specificTechDeployed || "",
        training: project.trainingToBeConducted || "",
        cestHealth: Boolean(project.cestHealth),
        cestEconomic: Boolean(project.cestEconomic),
        cestDrrm: Boolean(project.cestDrrm),
        cestEnvironmental: Boolean(project.cestEnvironmental),
        cestHrd: Boolean(project.cestHrd),
      }));

      const summaryMap = new Map<
        string,
        {
          provinceLabel: string;
          health: number;
          economic: number;
          drrm: number;
          environmental: number;
          hrd: number;
          total: number;
        }
      >();

      for (const row of rows) {
        const current = summaryMap.get(row.province) ?? {
          provinceLabel: row.provinceLabel,
          health: 0,
          economic: 0,
          drrm: 0,
          environmental: 0,
          hrd: 0,
          total: 0,
        };

        current.total += 1;
        current.health += row.cestHealth ? 1 : 0;
        current.economic += row.cestEconomic ? 1 : 0;
        current.drrm += row.cestDrrm ? 1 : 0;
        current.environmental += row.cestEnvironmental ? 1 : 0;
        current.hrd += row.cestHrd ? 1 : 0;
        summaryMap.set(row.province, current);
      }

      const summaryRows = Array.from(summaryMap.entries()).map(
        ([province, item]) => ({
          province,
          provinceLabel: item.provinceLabel,
          health: item.health,
          economic: item.economic,
          drrm: item.drrm,
          environmental: item.environmental,
          hrd: item.hrd,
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
    Permissions.PROJECT_TECHNOLOGY_VIEW,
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
  const { rows, summaryRows } = await getEntryPointExportData(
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
    `projectExport:file:entryPoints:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(
        sanitizeSheetName("CEST Entry Points"),
      );
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "Health & Nutrition", key: "health", width: 16 },
        { header: "Economic Development", key: "economic", width: 18 },
        { header: "DRRM / CCA", key: "drrm", width: 14 },
        { header: "Environmental", key: "environmental", width: 16 },
        { header: "HRD", key: "hrd", width: 10 },
        { header: "No. of Technologies", key: "techCount", width: 16 },
        { header: "Specific Technologies", key: "specificTech", width: 40 },
        { header: "Training", key: "training", width: 30 },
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
          health: row.health,
          economic: row.economic,
          drrm: row.drrm,
          environmental: row.environmental,
          hrd: row.hrd,
          techCount: row.techCount,
          specificTech: row.specificTech,
          training: row.training,
        })),
      );

      const summarySheet = workbook.addWorksheet(
        sanitizeSheetName("Summary by Entry Point"),
      );
      summarySheet.columns = [
        { header: "Province", key: "province", width: 20 },
        { header: "Health & Nutrition", key: "health", width: 16 },
        { header: "Economic Development", key: "economic", width: 18 },
        { header: "DRRM / CCA", key: "drrm", width: 14 },
        { header: "Environmental", key: "environmental", width: 16 },
        { header: "HRD", key: "hrd", width: 10 },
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
          health: summary.health,
          economic: summary.economic,
          drrm: summary.drrm,
          environmental: summary.environmental,
          hrd: summary.hrd,
          total: summary.total,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    ENTRY_POINTS_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "entry-points-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `cest-entry-points-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
