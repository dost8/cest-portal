import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { sanitizeSheetName } from "@/lib/excel";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { hasPermission } from "@/lib/rbac";
import { dbCache } from "@/lib/db-cache";
import { exportHeaders, logDataExport } from "@/lib/export-security";
import { getBeneficiaryExportData } from "@/lib/project-export-data";

const BENEFICIARY_EXPORT_FILE_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(session.user as any, Permissions.PROJECT_BENEFICIARIES_VIEW)
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const requestedProvinces = getRequestedProvinces(searchParams);
  const parsedYear = searchParams.get("year")
    ? Number.parseInt(searchParams.get("year")!, 10)
    : undefined;
  const year =
    typeof parsedYear === "number" && !Number.isNaN(parsedYear)
      ? parsedYear
      : undefined;
  const rows = await getBeneficiaryExportData(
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
    `projectExport:file:beneficiaries:xlsx:${exportKey}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(sanitizeSheetName("Beneficiaries"));
      sheet.columns = [
        { header: "CEST Code", key: "cestCode", width: 16 },
        { header: "Project Title", key: "title", width: 40 },
        { header: "Province", key: "province", width: 18 },
        { header: "Year", key: "year", width: 8 },
        { header: "Municipality", key: "municipality", width: 18 },
        { header: "Barangay", key: "barangay", width: 18 },
        { header: "Group Beneficiaries", key: "groupName", width: 28 },
        { header: "GIDA", key: "isGIDA", width: 8 },
        { header: "Conflict Area", key: "isConflictArea", width: 10 },
        { header: "Women's Org", key: "isWomensOrg", width: 10 },
        { header: "Indigenous People", key: "isIndigenousPeople", width: 10 },
        { header: "Marginalized", key: "isMarginalized", width: 10 },
        { header: "Communities", key: "communities", width: 12 },
        { header: "Group Benef.", key: "groups", width: 12 },
        { header: "Male", key: "male", width: 10 },
        { header: "Female", key: "female", width: 10 },
        { header: "Total Individual", key: "total", width: 14 },
        { header: "PWD", key: "pwd", width: 8 },
        { header: "Senior Citizen", key: "senior", width: 12 },
        { header: "Farmers", key: "farmers", width: 10 },
        { header: "Fisherfolk", key: "fisherfolk", width: 10 },
        { header: "PDL", key: "pdl", width: 8 },
        { header: "4Ps Count", key: "fourPs", width: 10 },
        { header: "4Ps Households", key: "fourPsHH", width: 14 },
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
          municipality: row.municipality,
          barangay: row.barangay,
          groupName: row.groupName,
          isGIDA: row.isGIDA,
          isConflictArea: row.isConflictArea,
          isWomensOrg: row.isWomensOrg,
          isIndigenousPeople: row.isIndigenousPeople,
          isMarginalized: row.isMarginalized,
          communities: row.communities,
          groups: row.groups,
          male: row.male,
          female: row.female,
          total: row.total,
          pwd: row.pwd,
          senior: row.senior,
          farmers: row.farmers,
          fisherfolk: row.fisherfolk,
          pdl: row.pdl,
          fourPs: row.fourPs,
          fourPsHH: row.fourPsHH,
        })),
      );

      return Buffer.from(await workbook.xlsx.writeBuffer());
    },
    BENEFICIARY_EXPORT_FILE_TTL,
  );
  await logDataExport(req, session.user as any, "beneficiaries-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });
  return new NextResponse(buffer as any, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `beneficiaries-report-${new Date().toISOString().split("T")[0]}.xlsx`,
    ),
  });
}
