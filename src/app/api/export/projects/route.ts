import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import ExcelJS from "exceljs";
import { formatMoneyColumns, sanitizeSheetName } from "@/lib/excel";
import { checkRateLimit } from "@/lib/rate-limit";
import { getUserIP } from "@/lib/device-info";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import {
  DetailedProjectExportPermissions,
  csvCell,
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  DetailedProjectExportRow,
  getDetailedProjectExportData,
} from "@/lib/project-export-data";

const CSV_HEADERS = [
  "Province",
  "CEST Code",
  "Project Title",
  "Year",
  "Implementing Agency",
  "Project Leader",
  "Secondary Implementing Agency",
  "Secondary Project Leader",
  "Date of Fund Release",
  "Check/LDDAP-ADA No.",
  "Fund Source",
  "Start Date",
  "End Date",
  "Extension/Realignment",
  "Project Status",
  "Due for Liquidation",
  "1st Semestral Report",
  "2nd Semestral Report",
  "Amount Disbursed (DOST)",
  "Internally Managed (DOST)",
  "Total DOST Funding",
  "Counterpart Source",
  "Counterpart Amount",
  "Secondary Proponent Funding Source",
  "Secondary Proponent Funding Amount",
  "Total Project Funding",
  "Link (Scanned Docs)",
  "Municipality",
  "Barangay",
  "Name of Group Beneficiaries",
  "GIDA",
  "Communities in Conflict",
  "Women's Org",
  "Indigenous People",
  "Marginalized",
  "No. of Communities",
  "No. of Group Beneficiaries",
  "Individual Male",
  "Individual Female",
  "Individual Total",
  "PWD",
  "Senior Citizen",
  "Farmers",
  "Fisherfolk",
  "Persons Deprived of Liberty",
  "4Ps Beneficiaries",
  "No. of Technologies",
  "Technologies Deployed",
  "Health & Nutrition",
  "Economic Development",
  "DRRM/CCA",
  "Environmental Protection",
  "Human Resource Dev",
  "Income Before",
  "Income After",
  "Income Change %",
  "Production Before",
  "Production After",
  "Production Change %",
  "Employment Before",
  "Employment After",
  "Employment Change %",
  "Date Liquidated",
  "Amount Liquidated",
  "Liquidation Status",
  "Unexpended Budget",
  "Utilization of Funds",
  "Donation Status",
  "Impact to Locality",
  "Remarks",
  "Objectives",
  "Accomplishments",
];

function buildCsvRow(row: DetailedProjectExportRow) {
  const values = [
    row.provinceCode,
    row.cestCode,
    row.title,
    row.year,
    row.implementingAgency,
    row.projectLeader,
    row.secondaryImplementingAgency,
    row.secondaryProjectLeader,
    row.dateOfFundRelease,
    row.checkLddapNo,
    row.fundSource,
    row.projectStart,
    row.projectEnd,
    row.extensionRealignment,
    row.status,
    row.liquidationDueDate,
    row.firstSemestralDeadline,
    row.secondSemestralDeadline,
    row.amountDisbursed || "",
    row.internallyManaged || "",
    row.dostFunding,
    row.counterpartFundingSource,
    row.counterpartFunding || "",
    row.secondaryFundingSource,
    row.secondaryFunding || "",
    row.totalFunding,
    row.driveLink,
    row.municipality,
    row.barangay,
    row.nameOfGroupBeneficiaries,
    row.isGIDA,
    row.isConflictArea,
    row.isWomensOrg,
    row.isIndigenousPeople,
    row.isMarginalizedCommunity,
    row.noOfCommunities || "",
    row.noOfGroupBeneficiaries || "",
    row.individualBeneficiariesMale || "",
    row.individualBeneficiariesFemale || "",
    row.noOfIndividualBeneficiaries || "",
    row.pwdBeneficiaries || "",
    row.seniorCitizenBeneficiaries || "",
    row.farmerBeneficiaries || "",
    row.fisherfolkBeneficiaries || "",
    row.personsDeprivedOfLiberty || "",
    row.noOf4PsBeneficiaries || "",
    row.noOfTechnologiesDeployed,
    row.technologyDeployed,
    row.epHealth,
    row.epEcon,
    row.epDRRM,
    row.epEnv,
    row.epHRD,
    row.incomeBefore || "",
    row.incomeAfter || "",
    row.incomeChangePercent || "",
    row.productionBefore || "",
    row.productionAfter || "",
    row.productionChangePercent || "",
    row.employmentBefore || "",
    row.employmentAfter || "",
    row.employmentChangePercent || "",
    row.dateLiquidated,
    row.amountLiquidated || "",
    row.liquidationStatus,
    row.unexpendedBudget || "",
    row.utilizationOfFundsStatus,
    row.donationStatus,
    row.impactToLocality,
    row.remarks,
    row.objectives,
    row.accomplishments,
  ];

  return values.map((value) => csvCell(value)).join(",");
}

const PROJECT_EXPORT_FILE_TTL = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const ip = getUserIP(req);
  const isAllowed = await checkRateLimit(ip, 10, 60000);
  if (!isAllowed) {
    return NextResponse.json(
      { error: "Too many export requests. Please try again later." },
      { status: 429 },
    );
  }

  const forbidden = requireExportPermissions(
    session.user as any,
    DetailedProjectExportPermissions,
  );
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "xlsx";
  const requestedProvinces = getRequestedProvinces(searchParams);
  const year = searchParams.get("year")
    ? parseInt(searchParams.get("year")!, 10)
    : undefined;
  const startDate = searchParams.get("startDate")
    ? new Date(searchParams.get("startDate")!)
    : undefined;
  const endDate = searchParams.get("endDate")
    ? new Date(searchParams.get("endDate")!)
    : undefined;
  const status = searchParams.get("status") || undefined;
  const liquidationStatus = searchParams.get("liquidationStatus") || undefined;
  const donationStatus = searchParams.get("donationStatus") || undefined;
  const fundSource = searchParams.get("fundSource") || undefined;
  const cestEntryPoint = searchParams.get("cestEntryPoint") || undefined;
  const beneficiaryType = searchParams.get("beneficiaryType") || undefined;
  const search = searchParams.get("search") || undefined;

  const { rows, provinceGroups, provinceSummaries } =
    await getDetailedProjectExportData(
      {
        id: session.user.id,
        role: session.user.role,
        province: session.user.province ?? undefined,
        email: session.user.email ?? undefined,
      },
      {
        requestedProvinces,
        year,
        startDate,
        endDate,
        status,
        liquidationStatus,
        donationStatus,
        fundSource,
        cestEntryPoint,
        beneficiaryType,
        search,
      },
    );

  if (format === "csv") {
    const csv = [
      CSV_HEADERS.map(csvCell).join(","),
      ...rows.map(buildCsvRow),
    ].join("\n");
    await logDataExport(req, session.user as any, "projects-detailed-csv", {
      requestedProvinces: requestedProvinces ?? null,
      year: year ?? null,
      rowCount: rows.length,
    });

    return new NextResponse(csv, {
      headers: exportHeaders(
        "text/csv",
        `cest-projects-${new Date().toISOString().split("T")[0]}.csv`,
      ),
    });
  }

  const buffer = await dbCache.get(
    `projectExport:file:detailed:xlsx:${JSON.stringify({
      viewerId: session.user.id,
      viewerRole: session.user.role,
      viewerProvince: session.user.province ?? null,
      viewerEmail: session.user.email ?? null,
      requestedProvinces: requestedProvinces ?? [],
      year: year ?? null,
      startDate: startDate?.toISOString() ?? null,
      endDate: endDate?.toISOString() ?? null,
      status: status ?? null,
      liquidationStatus: liquidationStatus ?? null,
      donationStatus: donationStatus ?? null,
      fundSource: fundSource ?? null,
      cestEntryPoint: cestEntryPoint ?? null,
      beneficiaryType: beneficiaryType ?? null,
      search: search ?? null,
    })}`,
    async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "CEST Portal";
      workbook.created = new Date();

      for (const [provinceCode, provinceRows] of Object.entries(
        provinceGroups,
      )) {
        const sheet = workbook.addWorksheet(
          sanitizeSheetName(provinceRows[0]?.provinceLabel || provinceCode),
        );

        sheet.columns = [
          { header: "Province", key: "provinceLabel", width: 16 },
          { header: "CEST Code No.", key: "cestCode", width: 16 },
          { header: "Project Title", key: "title", width: 40 },
          { header: "Year", key: "year", width: 8 },
          {
            header: "Implementing Agency",
            key: "implementingAgency",
            width: 28,
          },
          { header: "Project Leader", key: "projectLeader", width: 22 },
          {
            header: "Secondary Implementing Agency",
            key: "secondaryImplementingAgency",
            width: 28,
          },
          {
            header: "Secondary Project Leader",
            key: "secondaryProjectLeader",
            width: 22,
          },
          {
            header: "Date of Fund Release",
            key: "dateOfFundRelease",
            width: 18,
          },
          { header: "Check/LDDAP-ADA #", key: "checkLddapNo", width: 22 },
          { header: "Fund Source", key: "fundSource", width: 14 },
          { header: "Start Date", key: "projectStart", width: 14 },
          { header: "End Date", key: "projectEnd", width: 14 },
          {
            header: "Extension/Realignment",
            key: "extensionRealignment",
            width: 30,
          },
          { header: "Project Status", key: "status", width: 14 },
          {
            header: "Due for Liquidation",
            key: "liquidationDueDate",
            width: 18,
          },
          {
            header: "1st Semestral Report",
            key: "firstSemestralDeadline",
            width: 20,
          },
          {
            header: "2nd Semestral Report",
            key: "secondSemestralDeadline",
            width: 20,
          },
          {
            header: "Amount Disbursed (DOST)",
            key: "amountDisbursed",
            width: 22,
          },
          {
            header: "Internally Managed (DOST)",
            key: "internallyManaged",
            width: 22,
          },
          { header: "Total DOST Funding", key: "dostFunding", width: 18 },
          {
            header: "Counterpart Source",
            key: "counterpartFundingSource",
            width: 20,
          },
          {
            header: "Counterpart Amount",
            key: "counterpartFunding",
            width: 18,
          },
          {
            header: "Secondary Proponent Funding Source",
            key: "secondaryFundingSource",
            width: 24,
          },
          {
            header: "Secondary Proponent Funding Amount",
            key: "secondaryFunding",
            width: 24,
          },
          { header: "Total Project Funding", key: "totalFunding", width: 18 },
          { header: "Link (Scanned Docs)", key: "driveLink", width: 30 },
          { header: "Municipality", key: "municipality", width: 18 },
          { header: "Barangay", key: "barangay", width: 18 },
          {
            header: "Name of Group Beneficiaries",
            key: "nameOfGroupBeneficiaries",
            width: 28,
          },
          { header: "GIDA", key: "isGIDA", width: 8 },
          {
            header: "Communities in Conflict",
            key: "isConflictArea",
            width: 10,
          },
          { header: "Women's Organization", key: "isWomensOrg", width: 10 },
          { header: "Indigenous People", key: "isIndigenousPeople", width: 10 },
          {
            header: "Marginalized Community",
            key: "isMarginalizedCommunity",
            width: 10,
          },
          { header: "No. of Communities", key: "noOfCommunities", width: 14 },
          {
            header: "No. of Group Beneficiaries",
            key: "noOfGroupBeneficiaries",
            width: 14,
          },
          {
            header: "Individual - Male",
            key: "individualBeneficiariesMale",
            width: 14,
          },
          {
            header: "Individual - Female",
            key: "individualBeneficiariesFemale",
            width: 14,
          },
          {
            header: "Individual - Total",
            key: "noOfIndividualBeneficiaries",
            width: 14,
          },
          { header: "PWD", key: "pwdBeneficiaries", width: 10 },
          {
            header: "Senior Citizen",
            key: "seniorCitizenBeneficiaries",
            width: 12,
          },
          { header: "Farmers", key: "farmerBeneficiaries", width: 10 },
          { header: "Fisherfolk", key: "fisherfolkBeneficiaries", width: 10 },
          {
            header: "Persons Deprived of Liberty",
            key: "personsDeprivedOfLiberty",
            width: 12,
          },
          {
            header: "4Ps Beneficiaries",
            key: "noOf4PsBeneficiaries",
            width: 14,
          },
          {
            header: "No. of Technologies",
            key: "noOfTechnologiesDeployed",
            width: 14,
          },
          {
            header: "Technologies Deployed",
            key: "technologyDeployed",
            width: 40,
          },
          { header: "Health & Nutrition", key: "epHealth", width: 10 },
          { header: "Economic Development", key: "epEcon", width: 10 },
          { header: "DRRM/CCA", key: "epDRRM", width: 10 },
          { header: "Environmental Protection", key: "epEnv", width: 10 },
          { header: "Human Resource Dev", key: "epHRD", width: 10 },
          { header: "Income Before", key: "incomeBefore", width: 14 },
          { header: "Income After", key: "incomeAfter", width: 14 },
          { header: "Income Change %", key: "incomeChangePercent", width: 14 },
          { header: "Production Before", key: "productionBefore", width: 14 },
          { header: "Production After", key: "productionAfter", width: 14 },
          {
            header: "Production Change %",
            key: "productionChangePercent",
            width: 14,
          },
          { header: "Employment Before", key: "employmentBefore", width: 14 },
          { header: "Employment After", key: "employmentAfter", width: 14 },
          {
            header: "Employment Change %",
            key: "employmentChangePercent",
            width: 14,
          },
          { header: "Date Liquidated", key: "dateLiquidated", width: 16 },
          { header: "Amount Liquidated", key: "amountLiquidated", width: 18 },
          { header: "Liquidation Status", key: "liquidationStatus", width: 20 },
          { header: "Unexpended Budget", key: "unexpendedBudget", width: 18 },
          {
            header: "Utilization of Funds",
            key: "utilizationOfFundsStatus",
            width: 18,
          },
          { header: "Donation Status", key: "donationStatus", width: 16 },
          { header: "Impact to Locality", key: "impactToLocality", width: 40 },
          { header: "Remarks", key: "remarks", width: 30 },
          { header: "Objectives", key: "objectives", width: 40 },
          { header: "Accomplishments", key: "accomplishments", width: 40 },
        ];

        const headerRow = sheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
        headerRow.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF00A4F0" },
        };
        headerRow.alignment = { vertical: "middle" };

        sheet.addRows(provinceRows);

        formatMoneyColumns(sheet, [
          "amountDisbursed",
          "dostFunding",
          "counterpartFunding",
          "secondaryFunding",
          "totalFunding",
          "incomeBefore",
          "incomeAfter",
          "amountLiquidated",
          "unexpendedBudget",
        ]);
      }

      const summarySheet = workbook.addWorksheet(sanitizeSheetName("Summary"));
      summarySheet.columns = [
        { header: "Province", key: "province", width: 20 },
        { header: "Total Projects", key: "count", width: 16 },
        { header: "DOST Funding", key: "dostFunding", width: 20 },
        { header: "Total Funding", key: "totalFunding", width: 20 },
        { header: "Ongoing", key: "ongoing", width: 12 },
        { header: "Completed", key: "completed", width: 12 },
        { header: "Communities", key: "communities", width: 14 },
        { header: "Beneficiaries", key: "beneficiaries", width: 16 },
      ];

      const summaryHeaderRow = summarySheet.getRow(1);
      summaryHeaderRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      summaryHeaderRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF00A4F0" },
      };
      summarySheet.addRows(provinceSummaries);
      formatMoneyColumns(summarySheet, ["dostFunding", "totalFunding"]);

      const output = await workbook.xlsx.writeBuffer();
      return Buffer.from(output as ArrayBuffer);
    },
    PROJECT_EXPORT_FILE_TTL,
  );
  const timestamp = new Date().toISOString().split("T")[0];
  const user = session.user.name || "unknown";
  await logDataExport(req, session.user as any, "projects-detailed-xlsx", {
    requestedProvinces: requestedProvinces ?? null,
    year: year ?? null,
    rowCount: rows.length,
  });

  return new NextResponse(buffer as BodyInit, {
    headers: exportHeaders(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `CEST-Projects-${timestamp}-by-${user.replace(/\s/g, "_")}.xlsx`,
    ),
  });
}
