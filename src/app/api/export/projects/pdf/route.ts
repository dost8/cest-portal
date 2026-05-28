import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { jsPDF } from "jspdf";
import { Permissions } from "@/config/permissions";
import { getRequestedProvinces } from "@/lib/permissions";
import { dbCache } from "@/lib/db-cache";
import { drawJsPdfLetterhead } from "@/lib/jspdf-letterhead";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";
import {
  getProjectPdfExportData,
  type ProjectPdfExportData,
} from "@/lib/project-pdf-export-data";

const PROJECT_PDF_EXPORT_FILE_TTL = 5 * 60 * 1000;
const PROJECT_PDF_COL_WIDTHS = [30, 80, 12, 35, 30, 30, 25, 25];
const PROJECT_PDF_HEADERS = [
  "CEST Code",
  "Project Title",
  "Year",
  "Status",
  "DOST Funding",
  "Total Funding",
  "Communities",
  "Beneficiaries",
];
const PROJECT_PDF_PROVINCE_NAMES: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
};
const PROJECT_PDF_NUMBER_FORMATTER = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 0,
});
const PROJECT_PDF_CURRENCY_FORMATTER = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatProjectPdfNumber(value: number | null) {
  if (!value) return "-";
  return PROJECT_PDF_NUMBER_FORMATTER.format(value);
}

function formatProjectPdfCurrency(value: number | null) {
  if (!value) return "-";
  return PROJECT_PDF_CURRENCY_FORMATTER.format(value);
}

function truncateProjectTitle(title: string) {
  return title.length > 45 ? `${title.substring(0, 42)}...` : title;
}

export function buildProjectPdfExportBuffer({
  projects,
  provinceGroups,
  totalDost,
  totalBeneficiaries,
}: ProjectPdfExportData) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  let y = drawJsPdfLetterhead(doc);

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(16);
  doc.text("CEST Project Monitoring & Evaluation Portal", pageWidth / 2, y, {
    align: "center",
  });
  doc.setFontSize(10);
  doc.text(
    `Province Summary Report | Generated: ${new Date().toLocaleDateString()}`,
    pageWidth / 2,
    y + 7,
    { align: "center" },
  );
  y += 17;

  const drawHeader = () => {
    doc.setFillColor(255, 255, 255);
    doc.rect(10, y - 5, pageWidth - 20, 8, "F");
    doc.setDrawColor(0, 0, 0);
    doc.rect(10, y - 5, pageWidth - 20, 8);
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(7);
    let x = 12;
    for (let i = 0; i < PROJECT_PDF_HEADERS.length; i++) {
      doc.text(PROJECT_PDF_HEADERS[i], x, y);
      x += PROJECT_PDF_COL_WIDTHS[i];
    }
    doc.setTextColor(0, 0, 0);
    y += 6;
  };

  for (const [prov, provProjects] of Object.entries(provinceGroups)) {
    if (y > 180) {
      doc.addPage();
      y = drawJsPdfLetterhead(doc);
    }

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(
      `${PROJECT_PDF_PROVINCE_NAMES[prov] || prov} (${provProjects.length} projects)`,
      12,
      y,
    );
    doc.setFont("helvetica", "normal");
    y += 8;

    drawHeader();
    doc.setFontSize(6.5);

    for (const p of provProjects) {
      if (y > 190) {
        doc.addPage();
        y = drawJsPdfLetterhead(doc);
        drawHeader();
        doc.setFontSize(6.5);
      }

      let x = 12;
      const row = [
        p.cestCode,
        truncateProjectTitle(p.title),
        String(p.year),
        p.status,
        formatProjectPdfCurrency(p.dostFunding),
        formatProjectPdfCurrency(p.totalFunding),
        String(p.noOfCommunities || "-"),
        String(p.noOfIndividualBeneficiaries || "-"),
      ];
      for (let i = 0; i < row.length; i++) {
        doc.text(row[i], x, y);
        x += PROJECT_PDF_COL_WIDTHS[i];
      }
      y += 5;
    }

    y += 6;
  }

  y += 4;
  if (y > 180) {
    doc.addPage();
    y = drawJsPdfLetterhead(doc);
  }
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Summary", 12, y);
  doc.setFont("helvetica", "normal");
  y += 6;
  doc.setFontSize(8);
  doc.text(`Total Projects: ${projects.length}`, 12, y);
  y += 5;
  doc.text(
    `Total DOST Funding: PHP ${formatProjectPdfCurrency(totalDost)}`,
    12,
    y,
  );
  y += 5;
  doc.text(
    `Total Individual Beneficiaries: ${formatProjectPdfNumber(totalBeneficiaries)}`,
    12,
    y,
  );

  return Buffer.from(doc.output("arraybuffer"));
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const forbidden = requireExportPermissions(session.user as any, [
    Permissions.REPORT_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.PROJECT_BENEFICIARIES_VIEW,
  ]);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(req.url);
  const requestedProvinces = getRequestedProvinces(searchParams);
  const scopeKey = JSON.stringify({
    role: session.user.role ?? null,
    province: session.user.province ?? null,
    requestedProvinces,
  });

  const pdfBuffer = await dbCache.get(
    `projectPdfExport:file:v2:${scopeKey}`,
    async () => {
      const exportData = await getProjectPdfExportData(
        {
          id: session.user.id,
          role: session.user.role as any,
          province: session.user.province ?? undefined,
          email: session.user.email ?? undefined,
        },
        requestedProvinces,
      );
      return buildProjectPdfExportBuffer(exportData);
    },
    PROJECT_PDF_EXPORT_FILE_TTL,
  );
  const timestamp = new Date().toISOString().split("T")[0];
  await logDataExport(req, session.user as any, "projects-summary-pdf", {
    requestedProvinces: requestedProvinces ?? null,
  });

  return new NextResponse(pdfBuffer as unknown as BodyInit, {
    headers: exportHeaders("application/pdf", `CEST-Report-${timestamp}.pdf`),
  });
}
