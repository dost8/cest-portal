import { NextRequest, NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import {
  invalidateDocChecklistCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import { generatePDF } from "@/lib/pdf";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/rbac";
import { getSystemSettingValues } from "@/lib/system-settings";
import { exportHeaders, logDataExport } from "@/lib/export-security";
import {
  createDefaultLiquidationDocumentLetterForm,
  LIQUIDATION_DOCUMENT_FIELDS,
  LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS,
  normalizeLiquidationDocumentLetterForm,
  parseLiquidationDocumentRemarksEnvelope,
  resolveLiquidationDocumentLetterSignatory,
  serializeLiquidationDocumentRemarksEnvelope,
  type LiquidationDocumentLetterForm,
} from "@/lib/liquidation-document-letter";

export const runtime = "nodejs";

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

function paragraph(value: string) {
  return escapeHtml(value).replace(/\r?\n/g, "<br />");
}

function getSubmittedDocuments(
  checklist: Record<string, unknown> | null | undefined,
) {
  return LIQUIDATION_DOCUMENT_FIELDS.filter(
    (field) => checklist?.[field.key] === true,
  );
}

function getMissingDocuments(
  checklist: Record<string, unknown> | null | undefined,
) {
  return LIQUIDATION_DOCUMENT_FIELDS.filter(
    (field) => checklist?.[field.key] !== true,
  );
}

function documentList(
  items: { label: string }[],
  emptyText: string,
  ordered = false,
) {
  if (items.length === 0)
    return `<p class="muted">${escapeHtml(emptyText)}</p>`;
  const tag = ordered ? "ol" : "ul";
  return `<${tag}>${items.map((item) => `<li>${escapeHtml(item.label)}</li>`).join("")}</${tag}>`;
}

function renderLiquidationLetterHtml({
  project,
  letter,
  signatory,
}: {
  project: any;
  letter: LiquidationDocumentLetterForm;
  signatory: { name: string; designation: string; office: string };
}) {
  const submitted = getSubmittedDocuments(project.liquidationDocChecklist);
  const missing = getMissingDocuments(project.liquidationDocChecklist);
  const agency =
    letter.implementingAgency ||
    project.implementingAgency ||
    "the implementing agency";
  const recipientName = letter.recipientName || "";
  const recipientTitle = letter.recipientTitle || "";
  const recipientAddress = letter.recipientAddress || "";

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Liquidation Documents - ${escapeHtml(project.cestCode)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #000;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11.5px;
      line-height: 1.42;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .letter { width: 100%; }
    .date { margin-bottom: 26px; }
    .recipient { margin-bottom: 28px; line-height: 1.35; }
    .recipient .name { font-weight: 700; }
    p { margin: 0 0 15px; text-align: justify; }
    ol, ul { margin: 0 0 17px 22px; padding: 0; }
    li { margin: 3px 0; padding-left: 2px; }
    .muted { color: #333; font-style: italic; }
    .indent { margin-left: 20px; }
    .signature { margin-top: 24px; }
    .signature-space { height: 32px; }
    .sig-name { font-weight: 700; }
  </style>
</head>
<body>
  <main class="letter">
    <div class="date">${escapeHtml(formatDate(letter.date))}</div>

    <div class="recipient">
      ${recipientName ? `<div class="name">${escapeHtml(recipientName)}</div>` : ""}
      ${recipientTitle ? `<div>${escapeHtml(recipientTitle)}</div>` : ""}
      ${recipientAddress ? `<div>${paragraph(recipientAddress)}</div>` : ""}
    </div>

    <p>Dear ${escapeHtml(recipientName || "Sir/Madam")}:</p>

    ${
      submitted.length > 0
        ? `
      <p>
        This is to acknowledge with thanks the receipt of the following liquidation documents submitted for the CY
        ${escapeHtml(project.year)} CEST funded project entitled
        <strong>${escapeHtml(project.title)}</strong>, to wit:
      </p>

      ${documentList(submitted, "", true)}
    `
        : ""
    }

    ${
      missing.length > 0
        ? `
      <p>
        Please be informed that to fully liquidate the project, ${escapeHtml(agency)} must submit the following
        liquidation documents:
      </p>

      ${documentList(missing, "")}
    `
        : ""
    }

    ${letter.includeComment && letter.comment.trim() ? `<p>${paragraph(letter.comment.trim())}</p>` : ""}

    <p>
      We appreciate your cooperation in facilitating the submission of the required documents and revisions at the
      soonest possible time to complete the liquidation process.
    </p>

    <p>Thank you.</p>

    <div class="signature">
      <div>Very truly yours,</div>
      <div class="signature-space"></div>
      <div class="sig-name">${escapeHtml(signatory.name)}</div>
      <div>${escapeHtml([signatory.designation, signatory.office].filter(Boolean).join(", "))}</div>
    </div>
  </main>
</body>
</html>`;
}

async function getProject(projectId: string, user: any) {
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
      year: true,
      province: true,
      implementingAgency: true,
      liquidationDocChecklist: {
        select: {
          id: true,
          remarks: true,
          terminalReports: true,
          afr: true,
          par: true,
          lep: true,
          personnelList: true,
          rci: true,
          rd: true,
          copyOfOr: true,
          jev: true,
          insuranceWarranty: true,
          scheduleAP: true,
          reportIncome: true,
          certCompletion: true,
          form14: true,
          acctAfr: true,
          acctLep: true,
        },
      },
    },
  });
}

async function requireExportAccess() {
  const session = await auth();
  if (!session) {
    return {
      error: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  }

  if (
    !hasPermission(session.user as any, Permissions.CHECKLIST_DOC_VIEW) ||
    !hasPermission(session.user as any, Permissions.PROJECT_FUNDING_VIEW)
  ) {
    return {
      error: NextResponse.json({ message: "Forbidden" }, { status: 403 }),
    };
  }

  return { user: session.user as any };
}

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ projectId: string }> },
) {
  const access = await requireExportAccess();
  if (access.error) return access.error;

  const params = await props.params;
  const project = await getProject(params.projectId, access.user);
  if (!project)
    return NextResponse.json({ message: "Project not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const defaults = createDefaultLiquidationDocumentLetterForm(project);
  const existingEnvelope = parseLiquidationDocumentRemarksEnvelope(
    project.liquidationDocChecklist?.remarks,
    defaults,
  );
  const letter = normalizeLiquidationDocumentLetterForm(
    body?.letter,
    existingEnvelope.letter,
  );
  const remarks = serializeLiquidationDocumentRemarksEnvelope(
    existingEnvelope.notes,
    letter,
    defaults,
  );

  if (project.liquidationDocChecklist?.id) {
    await prisma.liquidationDocChecklist.update({
      where: { id: project.liquidationDocChecklist.id },
      data: { remarks },
    });
  } else {
    await prisma.liquidationDocChecklist.create({
      data: {
        projectId: project.id,
        status: "PENDING",
        remarks,
      },
    });
  }

  invalidateDocChecklistCache();
  invalidateProjectCache(project.id);
  return NextResponse.json({ letter });
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ projectId: string }> },
) {
  const access = await requireExportAccess();
  if (access.error) return access.error;

  const params = await props.params;
  const [project, signatoryValues] = await Promise.all([
    getProject(params.projectId, access.user),
    getSystemSettingValues([
      ...LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS,
    ]),
  ]);
  if (!project)
    return NextResponse.json({ message: "Project not found" }, { status: 404 });

  const defaults = createDefaultLiquidationDocumentLetterForm(project);
  const parsedRemarks = parseLiquidationDocumentRemarksEnvelope(
    project.liquidationDocChecklist?.remarks,
    defaults,
  );
  const signatory = resolveLiquidationDocumentLetterSignatory(signatoryValues);
  const html = renderLiquidationLetterHtml({
    project,
    letter: parsedRemarks.letter,
    signatory,
  });
  const pdf = await generatePDF(html, false, true, {
    format: "A4",
  });

  await logDataExport(req, access.user, "liquidation-letter-pdf", {
    projectId: project.id,
    cestCode: project.cestCode,
  });
  return new NextResponse(pdf as unknown as BodyInit, {
    headers: exportHeaders(
      "application/pdf",
      `Liquidation-Documents-${project.cestCode}.pdf`,
    ),
  });
}
