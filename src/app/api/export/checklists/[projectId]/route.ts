import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import {
  normalizeProjectRequirementEntriesForSections,
  type ProjectRequirementSection,
} from "@/config/checklist-templates";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import { EXCEL_COLORS, sanitizeSheetName, styleHeaderRow } from "@/lib/excel";
import {
  applyGiaRpmoEvaluationSignatories,
  createDefaultGiaRpmoEvaluationForm,
  GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS,
  parseProjectRequirementRemarksEnvelope,
  resolveGiaRpmoEvaluationSignatories,
  type GiaRpmoEvaluationForm,
} from "@/lib/gia-rpmo-evaluation-form";
import { generatePDF } from "@/lib/pdf";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSystemSettingValues } from "@/lib/system-settings";
import {
  exportHeaders,
  logDataExport,
  requireExportPermissions,
} from "@/lib/export-security";

const realignmentRequirementIds = [
  "realignment_letter_request_justification",
  "realignment_pstd_project_coordinator_endorsement",
  "realignment_prtec_highlights",
  "realignment_prtec_comments_compliance_form",
  "realignment_semi_annual_progress_report",
  "realignment_financial_report",
  "realignment_project_line_item_budget",
  "realignment_project_work_plan",
] as const;

const extensionRequirementIds = [
  "extension_letter_request_justification",
  "extension_pstd_project_coordinator_endorsement",
  "extension_prtec_highlights",
  "extension_prtec_comments_compliance_form",
  "extension_semi_annual_progress_report",
  "extension_audited_financial_report",
  "extension_project_work_plan",
  "extension_chronology_of_events",
] as const;

const transferFields = [
  {
    key: "letterRequest",
    label: "Letter request with justification from the proponent",
  },
  { key: "endorsement", label: "Endorsement from PSTD/Project Coordinator" },
  { key: "equipmentList", label: "List of Equipment Purchased" },
  { key: "par", label: "Property Acknowledgement Receipt (PAR)" },
  { key: "tafr", label: "Terminal Audited Financial Report received by COA" },
  { key: "ptr", label: "Executive Transfer Report (PTR)" },
  { key: "itr", label: "Inventory Transfer Report (ITR)" },
] as const;

const moneyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : dateFormatter.format(date);
}

function formatAmount(value: number | null | undefined) {
  return moneyFormatter.format(value || 0);
}

function safeEntries(
  value: string | null | undefined,
  sections: ProjectRequirementSection[],
) {
  if (!value) return {};
  try {
    return normalizeProjectRequirementEntriesForSections(
      JSON.parse(value),
      sections,
    );
  } catch {
    return {};
  }
}

function sectionItemsByIds(
  sections: ProjectRequirementSection[],
  ids: readonly string[],
) {
  const itemById = new Map(
    sections.flatMap((section) =>
      section.items.map((item) => [item.id, item.label] as const),
    ),
  );
  return ids.map((id) => ({ id, label: itemById.get(id) || id }));
}

function checkedMark(value: boolean) {
  return value ? "X" : "";
}

function htmlCheckbox(value: boolean, showCheck = true) {
  return `<span class="box${value ? " filled" : ""}">${value && showCheck ? "&#10003;" : ""}</span>`;
}

function isTransferSubmitted(
  field: (typeof transferFields)[number],
  project: any,
) {
  return project.donationRegistry?.[field.key] === "SUBMITTED";
}

function renderDocumentCell(
  item: { label: string; checked: boolean } | undefined,
) {
  if (!item) return `<td class="doc-item"></td>`;
  return `
    <td class="doc-item">
      ${htmlCheckbox(item.checked)}
      <span>${escapeHtml(item.label)}</span>
    </td>
  `;
}

function renderEvaluationHtml({
  project,
  form,
  sections,
}: {
  project: any;
  form: GiaRpmoEvaluationForm;
  sections: ProjectRequirementSection[];
}) {
  const entries = safeEntries(
    project.projectRequirementChecklist?.entries,
    sections,
  );
  const realignmentItems = sectionItemsByIds(
    sections,
    realignmentRequirementIds,
  );
  const extensionItems = sectionItemsByIds(sections, extensionRequirementIds);
  const realignmentDocs = realignmentItems.map((item) => ({
    label: item.label,
    checked: entries[item.id] === true,
  }));
  const extensionDocs = extensionItems.map((item) => ({
    label: item.label,
    checked: entries[item.id] === true,
  }));
  const transferDocs = transferFields.map((field) => ({
    label: field.label,
    checked: isTransferSubmitted(field, project),
  }));
  const documentRows = Array.from(
    {
      length: Math.max(
        realignmentDocs.length,
        extensionDocs.length,
        transferDocs.length,
      ),
    },
    (_, index) => `
      <tr>
        ${renderDocumentCell(realignmentDocs[index])}
        ${renderDocumentCell(extensionDocs[index])}
        ${renderDocumentCell(transferDocs[index])}
      </tr>
    `,
  ).join("");
  const accomplishmentLines = form.accomplishments
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>GIA RPMO Evaluation Form - ${escapeHtml(project.cestCode)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; font-size: 8.5px; line-height: 1.32; margin: 0; }
    .page { background: #fff; }
    .form { width: 172mm; margin: 23mm auto 0; }
    table { width: 100%; border-collapse: collapse; margin: 0; }
    td, th { border: 0; padding: 2px 3px; vertical-align: top; }
    .no-border td, .no-border th { border: 0; }
    .center { text-align: center; }
    .left { text-align: left; }
    .bold { font-weight: 700; }
    .title { font-size: 9.5px; text-transform: uppercase; }
    .section-title { font-weight: 700; }
    .label { width: 90px; font-weight: 700; }
    .box { display: inline-block; width: 12px; height: 12px; border: 1px solid #111; text-align: center; line-height: 11px; font-size: 9px; font-weight: 700; color: #fff; vertical-align: -2px; }
    .box.filled { background: #000; border-color: #000; }
    .check-cell { width: 20px; text-align: center; }
    .small { font-size: 8px; }
    .header-table td { padding: 0; }
    .office { margin-bottom: 20px; }
    .form-title { margin-bottom: 14px; }
    .request-table { margin-bottom: 14px; }
    .request-table td { padding: 1px 3px 3px; }
    .info-table { margin-bottom: 14px; }
    .info-table td { padding: 1px 3px 3px; }
    .content-table { margin-bottom: 14px; }
    .content-table td { padding: 1px 3px 4px; }
    .spacious-cell { min-height: 42px; white-space: pre-line; }
    .accomplishment-cell { min-height: 72px; }
    .doc-caption { font-weight: 700; margin: 4px 0 3px; }
    .signature { height: 74px; vertical-align: bottom; text-align: center; }
    .sig-name { display: inline-block; min-width: 170px; border-bottom: 1px solid #000; font-weight: 700; text-transform: uppercase; padding-bottom: 2px; }
    .doc-title { border: 1px solid #000; padding: 2px 4px; font-size: 7.7px; }
    .doc-section { margin-bottom: 16px; table-layout: fixed; }
    .doc-section td { border: 1px solid #000; }
    .doc-item { padding: 2px 4px; }
    .doc-item .box { margin-right: 4px; }
    .doc-item span:last-child { display: inline-block; width: calc(100% - 20px); vertical-align: top; }
    .recommendation-table { margin-bottom: 0; }
    .signatures { margin-top: 26px; }
    .signatures td { text-align: center; }
    .endorsed-spacer td { height: 22px; }
  </style>
</head>
<body>
  <div class="page">
    <div class="form">
    <table class="header-table office">
      <tr><td class="center bold title">Department of Science and Technology</td></tr>
      <tr><td class="center">Regional Office No. VIII</td></tr>
    </table>
    <table class="header-table form-title">
      <tr><td class="center bold title">GIA RPMO Evaluation Form</td></tr>
    </table>
    <table class="request-table">
      <tr>
        <td class="label">Request:</td>
        <td>${htmlCheckbox(form.request.realignmentOfLib, false)} Realignment of LIB</td>
        <td>${htmlCheckbox(form.request.extensionOfProjectDuration, false)} Extension of Project Duration</td>
        <td>${htmlCheckbox(form.request.others, false)} <em>Others (Please specify):</em> ${escapeHtml(form.request.othersText)}</td>
      </tr>
      <tr>
        <td></td>
        <td>${htmlCheckbox(form.request.firstRealignment, false)} 1st Realignment<br />${htmlCheckbox(form.request.secondRealignment, false)} 2nd Realignment<br />${htmlCheckbox(form.request.thirdRealignment, false)} 3rd Realignment</td>
        <td>${htmlCheckbox(form.request.firstExtension, false)} 1st Extension<br />${htmlCheckbox(form.request.secondExtension, false)} 2nd Extension<br />${htmlCheckbox(form.request.thirdExtension, false)} 3rd Extension</td>
        <td></td>
      </tr>
    </table>
    <table class="info-table">
      <tr><td class="label">Project title:</td><td>${escapeHtml(project.title)}</td></tr>
      <tr><td class="label">Proponent:</td><td>${escapeHtml(project.implementingAgency)}</td></tr>
      <tr><td class="label">Amount:</td><td>${escapeHtml(formatAmount(project.amountDisbursed ?? project.dostFunding))}</td></tr>
      <tr><td class="label">Date Evaluated:</td><td>${escapeHtml(formatDate(form.dateEvaluated))}</td></tr>
    </table>
    <table class="content-table">
      <tr><td class="section-title">Details of the Request:</td></tr>
      <tr><td class="spacious-cell">${escapeHtml(form.detailsOfRequest)}</td></tr>
      <tr><td class="section-title">Percentage of Fund Utilization:</td></tr>
      <tr><td class="left bold">${escapeHtml(form.fundUtilizationPercent)}${form.fundUtilizationPercent ? "%" : ""}</td></tr>
      <tr><td class="section-title">Accomplishment based on Progress Report submitted:</td></tr>
      <tr><td class="accomplishment-cell">${
        accomplishmentLines.length
          ? `<ol class="small" style="margin: 0 0 0 18px; padding: 0;">${accomplishmentLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ol>`
          : ""
      }</td></tr>
    </table>
    <div class="doc-caption">
      Completeness of Required Documents for the Request:
    </div>
    <table class="doc-section">
      <tr>
        <td class="center bold doc-title">REALIGNMENT OF LINE-ITEM-BUDGET (LIB)</td>
        <td class="center bold doc-title">EXTENSION OF PROJECT DURATION</td>
        <td class="center bold doc-title">TRANSFER OF OWNERSHIP</td>
      </tr>
      ${documentRows}
    </table>
    <table class="content-table recommendation-table">
      <tr><td><span class="bold">Recommendation:</span> ${escapeHtml(form.recommendation)}</td></tr>
    </table>
    <table class="no-border signatures">
      <tr>
        <td>Prepared by:</td>
        <td>Reviewed by:</td>
      </tr>
      <tr>
        <td class="signature"><span class="sig-name">${escapeHtml(form.preparedBy)}</span><br />${escapeHtml(form.preparedDesignation)}</td>
        <td class="signature"><span class="sig-name">${escapeHtml(form.reviewedBy)}</span><br />${escapeHtml(form.reviewedDesignation)}</td>
      </tr>
      <tr class="endorsed-spacer"><td colspan="2"></td></tr>
      <tr><td colspan="2" class="center">Endorsed for Approval:</td></tr>
      <tr><td colspan="2" class="signature"><span class="sig-name">${escapeHtml(form.endorsedBy)}</span><br />${escapeHtml(form.endorsedDesignation)}</td></tr>
    </table>
    </div>
  </div>
</body>
</html>`;
}

async function createEvaluationWorkbook(
  project: any,
  form: GiaRpmoEvaluationForm,
  sections: ProjectRequirementSection[],
) {
  const entries = safeEntries(
    project.projectRequirementChecklist?.entries,
    sections,
  );
  const realignmentItems = sectionItemsByIds(
    sections,
    realignmentRequirementIds,
  );
  const extensionItems = sectionItemsByIds(sections, extensionRequirementIds);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CEST Portal";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sanitizeSheetName("GIA RPMO Evaluation"));

  sheet.columns = [
    { key: "a", width: 20 },
    { key: "b", width: 34 },
    { key: "c", width: 34 },
    { key: "d", width: 34 },
  ];

  sheet.mergeCells("A1:D1");
  sheet.getCell("A1").value = "DEPARTMENT OF SCIENCE AND TECHNOLOGY";
  sheet.getCell("A1").alignment = { horizontal: "center" };
  sheet.getCell("A1").font = { bold: true };
  sheet.mergeCells("A2:D2");
  sheet.getCell("A2").value = "Regional Office No. VIII";
  sheet.getCell("A2").alignment = { horizontal: "center" };
  sheet.mergeCells("A4:D4");
  sheet.getCell("A4").value = "GIA RPMO EVALUATION FORM";
  sheet.getCell("A4").alignment = { horizontal: "center" };
  sheet.getCell("A4").font = { bold: true };

  const rows: Array<Array<string>> = [
    [],
    [
      "Request:",
      checkedMark(form.request.realignmentOfLib) + " Realignment of LIB",
      checkedMark(form.request.extensionOfProjectDuration) +
        " Extension of Project Duration",
      checkedMark(form.request.others) + " Others: " + form.request.othersText,
    ],
    [
      "",
      checkedMark(form.request.firstRealignment) + " 1st Realignment",
      checkedMark(form.request.firstExtension) + " 1st Extension",
      "",
    ],
    [
      "",
      checkedMark(form.request.secondRealignment) + " 2nd Realignment",
      checkedMark(form.request.secondExtension) + " 2nd Extension",
      "",
    ],
    [
      "",
      checkedMark(form.request.thirdRealignment) + " 3rd Realignment",
      checkedMark(form.request.thirdExtension) + " 3rd Extension",
      "",
    ],
    ["Project title:", project.title, "", ""],
    ["Proponent:", project.implementingAgency, "", ""],
    [
      "Amount:",
      formatAmount(project.amountDisbursed ?? project.dostFunding),
      "",
      "",
    ],
    ["Date Evaluated:", formatDate(form.dateEvaluated), "", ""],
    ["Details of the Request:", form.detailsOfRequest, "", ""],
    [
      "Percentage of Fund Utilization:",
      form.fundUtilizationPercent ? `${form.fundUtilizationPercent}%` : "",
      "",
      "",
    ],
    [
      "Accomplishment based on Progress Report submitted:",
      form.accomplishments,
      "",
      "",
    ],
    ["Recommendation:", form.recommendation, "", ""],
    [],
    [
      "REALIGNMENT OF LINE-ITEM-BUDGET (LIB)",
      "EXTENSION OF PROJECT DURATION",
      "TRANSFER OF OWNERSHIP",
      "",
    ],
  ];

  rows.forEach((row) => sheet.addRow(row));
  styleHeaderRow(sheet.getRow(19));
  sheet.mergeCells("B10:D10");
  sheet.mergeCells("B11:D11");
  sheet.mergeCells("B12:D12");
  sheet.mergeCells("B13:D13");
  sheet.mergeCells("B14:D14");
  sheet.getRow(14).height = 54;

  const start = 20;
  const maxRows = Math.max(
    realignmentItems.length,
    extensionItems.length,
    transferFields.length,
  );
  for (let index = 0; index < maxRows; index += 1) {
    const realignment = realignmentItems[index];
    const extension = extensionItems[index];
    const transfer = transferFields[index];
    sheet.addRow([
      realignment
        ? `${checkedMark(entries[realignment.id] === true)} ${realignment.label}`
        : "",
      extension
        ? `${checkedMark(entries[extension.id] === true)} ${extension.label}`
        : "",
      transfer
        ? `${checkedMark(isTransferSubmitted(transfer, project))} ${transfer.label}`
        : "",
      "",
    ]);
  }

  const signatureStart = start + maxRows + 2;
  const endorsedSignatureStart = signatureStart + 5;
  sheet.getCell(`A${signatureStart}`).value = "Prepared by:";
  sheet.getCell(`B${signatureStart}`).value = "Reviewed by:";
  sheet.getCell(`A${signatureStart + 2}`).value = form.preparedBy;
  sheet.getCell(`B${signatureStart + 2}`).value = form.reviewedBy;
  sheet.getCell(`A${signatureStart + 3}`).value = form.preparedDesignation;
  sheet.getCell(`B${signatureStart + 3}`).value = form.reviewedDesignation;
  sheet.mergeCells(`A${endorsedSignatureStart}:C${endorsedSignatureStart}`);
  sheet.mergeCells(
    `A${endorsedSignatureStart + 2}:C${endorsedSignatureStart + 2}`,
  );
  sheet.mergeCells(
    `A${endorsedSignatureStart + 3}:C${endorsedSignatureStart + 3}`,
  );
  sheet.getCell(`A${endorsedSignatureStart}`).value = "Endorsed for Approval:";
  sheet.getCell(`A${endorsedSignatureStart + 2}`).value = form.endorsedBy;
  sheet.getCell(`A${endorsedSignatureStart + 3}`).value =
    form.endorsedDesignation;
  [
    endorsedSignatureStart,
    endorsedSignatureStart + 2,
    endorsedSignatureStart + 3,
  ].forEach((rowNumber) => {
    sheet.getRow(rowNumber).alignment = {
      horizontal: "center",
      vertical: "top",
      wrapText: true,
    };
  });

  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: EXCEL_COLORS.border } },
        left: { style: "thin", color: { argb: EXCEL_COLORS.border } },
        bottom: { style: "thin", color: { argb: EXCEL_COLORS.border } },
        right: { style: "thin", color: { argb: EXCEL_COLORS.border } },
      };
      cell.alignment = { vertical: "top", wrapText: true };
    });
  });
  [
    endorsedSignatureStart,
    endorsedSignatureStart + 2,
    endorsedSignatureStart + 3,
  ].forEach((rowNumber) => {
    sheet.getCell(`A${rowNumber}`).alignment = {
      horizontal: "center",
      vertical: "top",
      wrapText: true,
    };
  });

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return buffer;
}

async function getProjectForExport(projectId: string, user: any) {
  return prisma.project.findFirst({
    where: {
      id: projectId,
      deleted: false,
      ...getProjectVisibilityFilter(user),
    } as any,
    select: {
      id: true,
      cestCode: true,
      title: true,
      implementingAgency: true,
      province: true,
      amountDisbursed: true,
      amountLiquidated: true,
      dostFunding: true,
      utilizationRate: true,
      extensionRealignment: true,
      projectRequirementChecklist: {
        select: {
          entries: true,
          remarks: true,
        },
      },
      donationRegistry: {
        select: {
          letterRequest: true,
          endorsement: true,
          equipmentList: true,
          par: true,
          tafr: true,
          ptr: true,
          itr: true,
        },
      },
    },
  });
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ projectId: string }> },
) {
  const params = await props.params;
  const session = await auth();
  if (!session)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const user = session.user as any;
  const forbidden = requireExportPermissions(user, [
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.DONATION_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
  ]);
  if (forbidden) return forbidden;

  const [sections, project, signatoryValues] = await Promise.all([
    getProjectRequirementSections(),
    getProjectForExport(params.projectId, user),
    getSystemSettingValues([...GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS]),
  ]);

  if (!project)
    return NextResponse.json({ message: "Project not found" }, { status: 404 });

  const signatories = resolveGiaRpmoEvaluationSignatories(signatoryValues);
  const defaults = applyGiaRpmoEvaluationSignatories(
    createDefaultGiaRpmoEvaluationForm(project),
    signatories,
  );
  const { evaluationForm } = parseProjectRequirementRemarksEnvelope(
    project.projectRequirementChecklist?.remarks,
    defaults,
  );
  const effectiveEvaluationForm = applyGiaRpmoEvaluationSignatories(
    evaluationForm,
    signatories,
  );
  const format =
    new URL(req.url).searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";
  const fileBase = `GIA-RPMO-Evaluation-${project.cestCode}`;

  if (format === "xlsx") {
    const workbook = await createEvaluationWorkbook(
      project,
      effectiveEvaluationForm,
      sections,
    );
    await logDataExport(req, user, "checklist-evaluation-xlsx", {
      projectId: project.id,
      cestCode: project.cestCode,
    });
    return new NextResponse(workbook as unknown as BodyInit, {
      headers: exportHeaders(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        `${fileBase}.xlsx`,
      ),
    });
  }

  const html = renderEvaluationHtml({
    project,
    form: effectiveEvaluationForm,
    sections,
  });
  const pdf = await generatePDF(html, false, false, {
    format: "A4",
    margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" },
  });
  await logDataExport(req, user, "checklist-evaluation-pdf", {
    projectId: project.id,
    cestCode: project.cestCode,
  });
  return new NextResponse(pdf as unknown as BodyInit, {
    headers: exportHeaders("application/pdf", `${fileBase}.pdf`),
  });
}
