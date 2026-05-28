import { format } from "date-fns";
import {
  LETTERHEAD_DEPARTMENT,
  LETTERHEAD_REGION,
  LETTERHEAD_REPUBLIC,
} from "@/lib/letterhead";
import { stripHtml } from "@/lib/plain-text";
import { sanitizeHtml } from "@/lib/sanitize";

export interface ProjectEmailData {
  cestCode: string;
  title: string;
  implementingAgency: string;
  projectLeader: string;
  projectLeaderEmail?: string | null;
  agencyEmail?: string | null;
  province: string;
  status: string;
  liquidationStatus?: string | null;
  semestralDeadline?: string | null;
  semestralReportingDeadline?: string | null;
  liquidationDueDate?: string | null;
  projectStart?: string | null;
  projectEnd?: string | null;
  dostFunding?: number | null;
  amountLiquidated?: number | null;
}

export interface QuarterlyReportEmailData {
  quarter: string;
  year: number;
  deadline: string;
  daysRemaining?: number;
}

export interface LiquidationStatusEmailData {
  projectName: string;
  oldStatus: string | null;
  newStatus: string;
  userName: string;
  province: string;
  timestamp: string;
}

export type EmailTemplateType =
  | "SEMESTRAL_DUE"
  | "SEMESTRAL_OVERDUE"
  | "SEMESTRAL_REPORTING_DUE"
  | "SEMESTRAL_REPORTING_OVERDUE"
  | "LIQUIDATION_DUE"
  | "LIQUIDATION_OVERDUE"
  | "LIQUIDATION_STATUS_UPDATE"
  | "TIMELINE_EXPIRY"
  | "TIMELINE_EXPIRED"
  | "QUARTERLY_REPORT_REMINDER"
  | "QUARTERLY_REPORT_URGENT"
  | "GENERAL"
  | "TEST";

export const emailTemplateLabels: Record<EmailTemplateType, string> = {
  SEMESTRAL_DUE: "1st Semestral Report — Upcoming Deadline",
  SEMESTRAL_OVERDUE: "1st Semestral Report — Overdue",
  SEMESTRAL_REPORTING_DUE: "2nd Semestral Report — Upcoming Deadline",
  SEMESTRAL_REPORTING_OVERDUE: "2nd Semestral Report — Overdue",
  LIQUIDATION_DUE: "Liquidation — Upcoming Deadline",
  LIQUIDATION_OVERDUE: "Liquidation — Overdue",
  LIQUIDATION_STATUS_UPDATE: "Liquidation — Status Update",
  TIMELINE_EXPIRY: "Project Timeline — Expiring Soon",
  TIMELINE_EXPIRED: "Project Timeline — Expired",
  QUARTERLY_REPORT_REMINDER: "Quarterly Report — Reminder",
  QUARTERLY_REPORT_URGENT: "Quarterly Report — Urgent",
  GENERAL: "General Notification",
  TEST: "Test Email",
};

export interface EmailTemplateConfig {
  republicLabel: string;
  departmentName: string;
  regionalOfficeName: string;
  systemName: string;
  signoffLine: string;
  signatureName: string;
  signatureTitle: string;
  footerOfficeName: string;
  footerAddress: string;
  contactEmail: string;
  contactPhone: string;
  subjectPrefix: string;
  useSignatureImage: boolean;
}

export interface EmailTemplateTokens {
  [key: string]: string;
}

export const DEFAULT_EMAIL_TEMPLATE_CONFIG: EmailTemplateConfig = {
  republicLabel: LETTERHEAD_REPUBLIC,
  departmentName: LETTERHEAD_DEPARTMENT,
  regionalOfficeName: LETTERHEAD_REGION,
  systemName: "CEST Monitoring Portal",
  signoffLine: "Very truly yours,",
  signatureName: "CEST RPMO Team",
  signatureTitle: "Monitoring and Evaluation Unit",
  footerOfficeName: `${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}`,
  footerAddress: "Government Center, Candahug, Palo, Leyte 6501",
  contactEmail: "info.cestnco@gmail.com",
  contactPhone: "09688644350 / 09919003379",
  subjectPrefix: "",
  useSignatureImage: true,
};

const DOST_BLUE = "#000000";
const SLATE_800 = "#000000";
const SLATE_600 = "#000000";
const SLATE_500 = "#000000";
const BG_LIGHT = "#f7f9fb";
const MUTED_BG = "#eef2f6";
const BORDER_COLOR = "#d5dde6";
const WARNING_AMBER = "#000000";
const DANGER_RED = "#000000";

function emailIcon(label: string) {
  return `<span aria-hidden="true" style="display:inline-block;width:22px;height:22px;border:1px solid #000000;border-radius:999px;color:#000000;font-size:12px;font-weight:800;line-height:20px;text-align:center;margin-right:8px;vertical-align:middle;">${label}</span>`;
}

function fmt(dateStr: string | null | undefined) {
  if (!dateStr) return "N/A";
  try {
    return format(new Date(dateStr), "MMMM d, yyyy");
  } catch {
    return "N/A";
  }
}

function formatCurrency(value: number | null | undefined) {
  if (value === null || value === undefined) return "N/A";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  }).format(value);
}

function portalButton(url: string, label: string) {
  return `
    <div style="margin: 32px 0; text-align: center;">
      <!--[if mso]>
        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="10%" stroke="t" strokecolor="#000000" fillcolor="#ffffff">
          <w:anchorlock/>
          <center style="color:#000000;font-family:sans-serif;font-size:15px;font-weight:bold;">${label}</center>
        </v:roundrect>
      <![endif]-->
      <a href="${url}" style="background-color:#ffffff;border:1px solid #000000;border-radius:8px;color:#000000;display:inline-block;font-family:sans-serif;font-size:15px;font-weight:bold;line-height:48px;text-align:center;text-decoration:none;width:240px;-webkit-text-size-adjust:none;mso-hide:all;box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); transition: all 0.2s ease;">${label}</a>
    </div>
  `;
}

function textFooter(config: EmailTemplateConfig) {
  return [
    "",
    config.signoffLine,
    config.signatureName,
    config.signatureTitle,
    config.footerOfficeName,
    config.footerAddress,
    config.contactPhone,
    config.contactEmail,
  ]
    .filter(Boolean)
    .join("\n");
}

function applySubjectPrefix(subject: string, config: EmailTemplateConfig) {
  const prefix = config.subjectPrefix.trim();
  if (!prefix || subject.startsWith(prefix)) return subject;
  return `${prefix} ${subject}`;
}

export function applyEmailTemplateSubjectPrefix(
  subject: string,
  config: EmailTemplateConfig,
) {
  return applySubjectPrefix(subject, config);
}

function finishEmailTemplate(
  template: { subject: string; html: string; text: string },
  config: EmailTemplateConfig,
) {
  return {
    subject: applySubjectPrefix(template.subject, config),
    html: template.html,
    text: `${template.text}\n${textFooter(config)}`,
  };
}

function footerBlock(config: EmailTemplateConfig) {
  if (config.useSignatureImage) return "";

  return `
          <!-- Footer -->
          <tr>
            <td class="footer" style="background:${MUTED_BG};padding:32px 48px; border-top:1px solid ${BORDER_COLOR};">
              <table cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center">
                    <p style="margin:0;font-size:12px;color:${SLATE_500};line-height:1.8;text-align:center;">
                      <strong>${config.footerOfficeName}</strong><br/>
                      ${config.footerAddress}<br/>
                      ${config.contactPhone ? `${config.contactPhone}<br/>` : ""}
                      <a href="mailto:${config.contactEmail}" style="color:${DOST_BLUE};text-decoration:none;font-weight:700;">${config.contactEmail}</a>
                    </p>
                    <p style="margin:16px 0 0; font-size:11px; color:${SLATE_500};">
                      &copy; ${new Date().getFullYear()} DOST Eastern Visayas. All rights reserved.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
  `;
}

function signatureBlock(config: EmailTemplateConfig) {
  if (config.useSignatureImage) {
    return `
      <p style="margin:0 0 12px;font-size:15px;color:${SLATE_600};line-height:1.6;">${config.signoffLine}</p>
      <img src="cid:cest_email_signature" alt="${config.signatureName} email signature" style="display:block;max-width:100%;width:520px;height:auto;border:0;" />
    `;
  }

  return `
    <p style="margin:0;font-size:15px;color:${SLATE_600};line-height:1.6;">
      ${config.signoffLine}<br/>
      <strong style="color:${SLATE_800}; font-size:16px;">${config.signatureName}</strong><br/>
      <span style="font-size:13px;color:${SLATE_500};font-weight:500;">${config.signatureTitle}</span>
    </p>
  `;
}

function getTemplateHeaderColor(type: EmailTemplateType) {
  if (type.includes("OVERDUE") || type.includes("URGENT")) return DANGER_RED;
  if (type === "TIMELINE_EXPIRED") return "#000000";
  return DOST_BLUE;
}

function stripHtmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function textToEmailHtml(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/<[a-z][\s\S]*>/i.test(trimmed)) return sanitizeHtml(trimmed);

  return trimmed
    .split(/\n{2,}/)
    .map((paragraph) => {
      const lines = escapeHtml(paragraph)
        .split(/\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join("<br/>");
      return `<p style="font-size:16px;color:${SLATE_800};line-height:1.7;margin:0 0 18px;">${lines}</p>`;
    })
    .join("");
}

export function getEmailTemplateTokens(
  type: EmailTemplateType,
  data:
    | ProjectEmailData
    | QuarterlyReportEmailData
    | LiquidationStatusEmailData,
  customMessage?: string,
): EmailTemplateTokens {
  const portalUrl =
    process.env.NEXT_PUBLIC_BASE_URL || "https://cest-portal.dost8.ph";
  const tokens: EmailTemplateTokens = {
    portalUrl,
    templateType: type,
    templateLabel: emailTemplateLabels[type],
    currentDate: format(new Date(), "MMMM d, yyyy"),
    customMessage: customMessage || "",
  };

  if ("cestCode" in data) {
    tokens.cestCode = data.cestCode;
    tokens.projectCode = data.cestCode;
    tokens.title = stripHtml(data.title);
    tokens.projectTitle = stripHtml(data.title);
    tokens.implementingAgency = data.implementingAgency;
    tokens.projectLeader = data.projectLeader;
    tokens.projectLeaderEmail = data.projectLeaderEmail || "";
    tokens.agencyEmail = data.agencyEmail || "";
    tokens.province = data.province.replace(/_/g, " ");
    tokens.status = data.status;
    tokens.liquidationStatus = (data.liquidationStatus || "").replace(
      /_/g,
      " ",
    );
    tokens.semestralDeadline = fmt(data.semestralDeadline);
    tokens.semestralReportingDeadline = fmt(data.semestralReportingDeadline);
    tokens.liquidationDueDate = fmt(data.liquidationDueDate);
    tokens.projectStart = fmt(data.projectStart);
    tokens.projectEnd = fmt(data.projectEnd);
    tokens.dostFunding = formatCurrency(data.dostFunding);
    tokens.amountLiquidated = formatCurrency(data.amountLiquidated);
    tokens.projectUrl = `${portalUrl}/projects/${data.cestCode}`;
  }

  if ("quarter" in data) {
    tokens.quarter = data.quarter;
    tokens.year = String(data.year);
    tokens.deadline = data.deadline;
    tokens.daysRemaining = String(data.daysRemaining || 7);
  }

  if ("projectName" in data) {
    tokens.projectName = stripHtml(data.projectName);
    tokens.oldStatus = data.oldStatus || "None";
    tokens.newStatus = data.newStatus;
    tokens.userName = data.userName;
    tokens.province = data.province;
    tokens.timestamp = data.timestamp;
  }

  return tokens;
}

export function renderEmailTemplateString(
  template: string,
  tokens: EmailTemplateTokens,
) {
  return template.replace(
    /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g,
    (_match, key: string) => tokens[key] ?? "",
  );
}

export function buildCustomEmailTemplate(
  type: EmailTemplateType,
  data:
    | ProjectEmailData
    | QuarterlyReportEmailData
    | LiquidationStatusEmailData,
  subjectTemplate: string,
  bodyTemplate: string,
  config: EmailTemplateConfig = DEFAULT_EMAIL_TEMPLATE_CONFIG,
  customMessage?: string,
) {
  const tokens = getEmailTemplateTokens(type, data, customMessage);
  const subject = stripHtmlToText(
    renderEmailTemplateString(subjectTemplate, tokens),
  ).replace(/[\r\n]+/g, " ");
  const renderedBody = renderEmailTemplateString(bodyTemplate, tokens);
  const bodyHtml = textToEmailHtml(renderedBody);
  const html = baseLayout(bodyHtml, getTemplateHeaderColor(type), config);
  const text = stripHtmlToText(renderedBody);

  return finishEmailTemplate({ subject, html, text }, config);
}

const baseLayout = (
  content: string,
  _headerColor: string,
  config: EmailTemplateConfig = DEFAULT_EMAIL_TEMPLATE_CONFIG,
) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>CEST Monitoring Portal</title>
  <style>
    @media only screen and (max-width: 620px) {
      .container { width: 100% !important; border-radius: 0 !important; }
      .content { padding: 30px 20px !important; }
      .header { padding: 24px 20px !important; }
      .footer { padding: 24px 20px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${BG_LIGHT};font-family:'Segoe UI', system-ui, -apple-system, sans-serif;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:${BG_LIGHT};padding:40px 0;">
    <tr>
      <td align="center">
        <table class="container" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 18px 28px -18px rgba(31,41,55,0.45);border:1px solid ${BORDER_COLOR};">

          <!-- Header Letterhead -->
          <tr>
            <td class="header" style="background:#ffffff;padding:24px 40px;border-bottom:1px solid ${BORDER_COLOR};">
              <table cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td valign="middle" width="64" style="width:64px;">
                    <img src="cid:dost_logo" alt="DOST logo" width="56" height="56" style="display:block;width:56px;height:56px;border:0;" />
                  </td>
                  <td valign="middle" align="center" style="text-align:center;">
                    <p style="margin:0;color:#000000;font-size:11px;font-weight:400;line-height:1.35;">${config.republicLabel}</p>
                    <p style="margin:2px 0 0;color:#000000;font-size:15px;font-weight:800;line-height:1.35;">${config.departmentName}</p>
                    <p style="margin:2px 0 0;color:#000000;font-size:12px;font-weight:600;line-height:1.35;">${config.regionalOfficeName}</p>
                  </td>
                  <td valign="middle" align="right" width="64" style="width:64px;">
                    <img src="cid:bagong_pilipinas_logo" alt="Bagong Pilipinas logo" width="56" height="56" style="display:block;width:56px;height:56px;border:0;" />
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td class="content" style="padding:48px 48px 32px;">
              <div style="color:${SLATE_800}; line-height:1.6;">
                ${content}
              </div>
            </td>
          </tr>

          <!-- Professional Sign-off -->
          <tr>
            <td style="padding:0 48px 48px;">
              <div style="border-top:1px solid ${MUTED_BG}; padding-top:32px;">
                ${signatureBlock(config)}
              </div>
            </td>
          </tr>

          ${footerBlock(config)}

        </table>

      </td>
    </tr>
  </table>
</body>
</html>
`;

function projectInfoTable(project: ProjectEmailData) {
  const row = (label: string, value: string, isAlt: boolean) => `
    <tr style="background:${isAlt ? BG_LIGHT : "#ffffff"};">
      <td style="padding:12px 16px;color:${SLATE_500};font-size:12px;font-weight:600;width:35%;border-bottom:1px solid ${MUTED_BG};">${label}</td>
      <td style="padding:12px 16px;color:${SLATE_800};font-size:13px;font-weight:500;border-bottom:1px solid ${MUTED_BG};">${value}</td>
    </tr>
  `;

  return `
    <div style="margin:24px 0;border:1px solid ${BORDER_COLOR};border-radius:8px;overflow:hidden;">
      <div style="background:${BG_LIGHT};padding:10px 16px;border-bottom:1px solid ${BORDER_COLOR};">
        <span style="font-size:11px;font-weight:700;color:${SLATE_600};letter-spacing:0.5px;text-transform:uppercase;">Project Overview</span>
      </div>
      <table width="100%" cellpadding="0" cellspacing="0">
        ${row("CEST / GIA Code", `<strong style="color:${DOST_BLUE};">${project.cestCode}</strong>`, false)}
        ${row("Project Title", escapeHtml(stripHtml(project.title)), true)}
        ${row("Implementing Agency", project.implementingAgency, false)}
        ${row("Project Leader", project.projectLeader, true)}
        ${row("Province", project.province.replace(/_/g, " "), false)}
        ${row("Current Status", `<span style="display:inline-block;padding:2px 8px;background:#ffffff;color:#000000;border:1px solid #000000;border-radius:4px;font-size:11px;font-weight:600;">${project.status}</span>`, true)}
      </table>
    </div>
  `;
}

function calloutBox(color: string, bg: string, text: string) {
  return `
    <div style="background:${bg};border-radius:6px;padding:16px 20px;margin:24px 0;box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);">
      <p style="margin:0;color:${color};font-size:14px;line-height:1.6;">${text}</p>
    </div>
  `;
}

export function buildEmailTemplate(
  type: EmailTemplateType,
  data:
    | ProjectEmailData
    | QuarterlyReportEmailData
    | LiquidationStatusEmailData,
  customMessage?: string,
  config: EmailTemplateConfig = DEFAULT_EMAIL_TEMPLATE_CONFIG,
): { subject: string; html: string; text: string } {
  const layout = (content: string, headerColor: string) =>
    baseLayout(content, headerColor, config);
  const finish = (template: { subject: string; html: string; text: string }) =>
    finishEmailTemplate(template, config);

  // Handle Liquidation Status Updates
  if (type === "LIQUIDATION_STATUS_UPDATE") {
    const rawStatusData = data as LiquidationStatusEmailData;
    const statusData = {
      ...rawStatusData,
      projectName: stripHtml(rawStatusData.projectName),
    };
    const subject = `[STATUS UPDATE] Liquidation — ${statusData.projectName}`;
    const html = layout(
      `
      <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Liquidation Status Update</h2>
      <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">The liquidation status for <strong>${statusData.projectName}</strong> has been updated.</p>

      ${calloutBox(DOST_BLUE, "#f0f9ff", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">New Status</span><strong style="font-size:18px;">${statusData.newStatus}</strong><br/><span style="font-size:13px; opacity:0.7;">Previous: ${statusData.oldStatus || "None"}</span>`)}

      <div style="background:#ffffff;border:1px solid ${BORDER_COLOR};border-radius:8px;padding:24px;margin:24px 0; box-shadow:0 1px 3px rgba(31,41,55,0.08);">
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
          <tr>
            <td style="padding:10px 0;color:${SLATE_500};width:120px; font-weight:600;">Updated By</td>
            <td style="padding:10px 0;color:${SLATE_800};font-weight:700;">${statusData.userName}</td>
          </tr>
          <tr>
            <td style="padding:10px 0;color:${SLATE_500}; font-weight:600;">Province</td>
            <td style="padding:10px 0;color:${SLATE_800}; font-weight:600;">${statusData.province}</td>
          </tr>
          <tr>
            <td style="padding:10px 0;color:${SLATE_500}; font-weight:600;">Timestamp</td>
            <td style="padding:10px 0;color:${SLATE_800}; font-weight:600;">${statusData.timestamp}</td>
          </tr>
        </table>
      </div>

      <p style="margin-top:24px;font-size:13px;color:${SLATE_500}; text-align:center;">This is an automated notification based on recent system activity.</p>
      `,
      DOST_BLUE,
    );
    const text = `[DOST Eastern Visayas] Liquidation Status Update\n\nProject: ${statusData.projectName}\nNew Status: ${statusData.newStatus}\nUpdated By: ${statusData.userName}\n\nView details in the portal.\n\nFor inquiries: info.cestnco@gmail.com`;
    return finish({ subject, html, text });
  }

  // Handle Quarterly Reports
  if (type === "QUARTERLY_REPORT_REMINDER") {
    const report = data as QuarterlyReportEmailData;
    const subject = `[OFFICIAL NOTICE] Quarterly Report Reminder — ${report.quarter} ${report.year}`;
    const html = layout(
      `
      <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Quarterly Report Reminder</h2>
      <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">The submission deadline for the <strong>${report.quarter} ${report.year}</strong> quarterly report is approaching.</p>

      ${calloutBox(WARNING_AMBER, "#fffbeb", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Submission Deadline</span><strong style="font-size:20px;">${report.deadline}</strong><br/><span style="font-size:13px; opacity:0.8;">Please ensure all required data is submitted before this date.</span>`)}

      <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
        Dear <strong>CEST Team</strong>,
      </p>
      <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
        This is a reminder to prepare and submit the quarterly report for <strong>${report.quarter} ${report.year}</strong>.
        Timely submission ensures accurate monitoring and evaluation of project implementations across the region.
      </p>

      <p style="margin-top:32px;font-size:14px;color:${SLATE_500}; line-height:1.6;">
        If you have already submitted your report, please disregard this message. For any clarifications, please coordinate with the regional office.
      </p>
      `,
      DOST_BLUE,
    );
    const text = `[DOST Eastern Visayas] Quarterly Report Reminder\n\nPeriod: ${report.quarter} ${report.year}\nDeadline: ${report.deadline}\n\nPlease submit on time.\n\nFor inquiries: info.cestnco@gmail.com`;
    return finish({ subject, html, text });
  }

  if (type === "QUARTERLY_REPORT_URGENT") {
    const report = data as QuarterlyReportEmailData;
    const subject = `[URGENT] Quarterly Report Due Soon — ${report.quarter} ${report.year}`;
    const html = layout(
      `
      <h2 style="margin:0 0 12px;color:${DANGER_RED};font-size:24px;font-weight:800;">Urgent: Report Deadline</h2>
      <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">The deadline for the <strong>${report.quarter} ${report.year}</strong> quarterly report is in <strong>${report.daysRemaining || 7} days</strong>.</p>

      ${calloutBox(DANGER_RED, "#fef2f2", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Action Required</span><strong style="font-size:20px;">SUBMIT WITHIN ${report.daysRemaining || 7} DAYS</strong><br/><span style="font-size:13px; opacity:0.8;">Final Deadline: <strong>${report.deadline}</strong></span>`)}

      <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
        Dear <strong>CEST Team</strong>,
      </p>
      <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
        This is an urgent reminder that the quarterly report for <strong>${report.quarter} ${report.year}</strong> is due very soon.
        Please prioritize the completion of this report to avoid delays in regional monitoring.
      </p>

      <p style="margin-top:32px;font-size:14px;color:${DANGER_RED}; font-weight:600; text-align:center;">
        Contact the regional office immediately if you encounter any technical issues.
      </p>
      `,
      DANGER_RED,
    );
    const text = `[DOST Eastern Visayas] URGENT: Quarterly Report Due Soon\n\nPeriod: ${report.quarter} ${report.year}\nDeadline: ${report.deadline}\nDays Remaining: ${report.daysRemaining || 7}\n\nPlease submit immediately.\n\nFor inquiries: info.cestnco@gmail.com`;
    return finish({ subject, html, text });
  }

  const rawProject = data as ProjectEmailData;
  const project = { ...rawProject, title: stripHtml(rawProject.title) };

  switch (type) {
    case "SEMESTRAL_DUE": {
      const deadline = fmt(project.semestralDeadline);
      const subject = `[OFFICIAL NOTICE] Semestral Report Reminder — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Semestral Report Reminder</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">Your semestral report submission deadline is approaching for the CEST project implementation.</p>

        ${calloutBox(WARNING_AMBER, "#fffbeb", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Submission Deadline</span><strong style="font-size:20px;">${deadline}</strong><br/><span style="font-size:13px; opacity:0.8;">Please ensure your report is submitted on or before this date.</span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          This is to formally remind you that the semestral report for your project is due on <strong>${deadline}</strong>.
          Timely submission is critical for project monitoring and ensures the continuous release of funds.
        </p>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:13px;color:${SLATE_500};font-style:italic; text-align:center;">Note: If you have recently submitted your report, please disregard this automated notification.</p>
        `,
        DOST_BLUE,
      );
      const text = `[DOST Eastern Visayas] Semestral Report Reminder\n\nProject: ${project.cestCode} - ${project.title}\nDeadline: ${deadline}\n\nDear ${project.projectLeader},\n\nThis is a reminder that your semestral report is due on ${deadline}. Please submit on time.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "SEMESTRAL_OVERDUE": {
      const deadline = fmt(project.semestralDeadline);
      const subject = `[URGENT] OVERDUE: Semestral Report — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${DANGER_RED};font-size:24px;font-weight:800;">Semestral Report Overdue</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">Our records indicate that your semestral report submission is now past its deadline.</p>

        ${calloutBox(DANGER_RED, "#fef2f2", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Urgent Action Required</span><strong style="font-size:20px;">IMMEDIATE SUBMISSION</strong><br/><span style="font-size:13px; opacity:0.8;">The deadline was <strong>${deadline}</strong>.</span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          We have not received the required semestral report for your CEST project which was due on <strong>${deadline}</strong>.
          Continued non-compliance may lead to project suspension or delays in future fund allocations.
        </p>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:14px;color:${SLATE_600}; line-height:1.6;">
          Please contact the regional office immediately if you encounter any technical issues or require assistance with the submission process.
        </p>
        `,
        DANGER_RED,
      );
      const text = `[DOST Eastern Visayas] OVERDUE: Semestral Report\n\nProject: ${project.cestCode} - ${project.title}\nDeadline Passed: ${deadline}\n\nDear ${project.projectLeader},\n\nYour semestral report is overdue. Please submit immediately.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "SEMESTRAL_REPORTING_DUE": {
      const deadline = fmt(project.semestralReportingDeadline);
      const subject = `[OFFICIAL NOTICE] 2nd Semestral Report Reminder — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">2nd Semestral Report Reminder</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">Your 2nd semestral report submission deadline is approaching for the CEST project implementation.</p>

        ${calloutBox(WARNING_AMBER, "#fffbeb", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Submission Deadline</span><strong style="font-size:20px;">${deadline}</strong><br/><span style="font-size:13px; opacity:0.8;">Please ensure your report is submitted on or before this date.</span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          This is to formally remind you that the 2nd semestral report for your project is due on <strong>${deadline}</strong>.
          Timely submission is critical for project monitoring and ensures the continuous release of funds.
        </p>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:13px;color:${SLATE_500};font-style:italic; text-align:center;">Note: If you have recently submitted your report, please disregard this automated notification.</p>
        `,
        DOST_BLUE,
      );
      const text = `[DOST Eastern Visayas] 2nd Semestral Report Reminder\n\nProject: ${project.cestCode} - ${project.title}\nDeadline: ${deadline}\n\nDear ${project.projectLeader},\n\nThis is a reminder that your 2nd semestral report is due on ${deadline}. Please submit on time.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "SEMESTRAL_REPORTING_OVERDUE": {
      const deadline = fmt(project.semestralReportingDeadline);
      const subject = `[URGENT] OVERDUE: 2nd Semestral Report — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${DANGER_RED};font-size:24px;font-weight:800;">2nd Semestral Report Overdue</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">Our records indicate that your 2nd semestral report submission is now past its deadline.</p>

        ${calloutBox(DANGER_RED, "#fef2f2", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Urgent Action Required</span><strong style="font-size:20px;">IMMEDIATE SUBMISSION</strong><br/><span style="font-size:13px; opacity:0.8;">The deadline was <strong>${deadline}</strong>.</span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          We have not received the required 2nd semestral report for your CEST project which was due on <strong>${deadline}</strong>.
          Continued non-compliance may lead to project suspension or delays in future fund allocations.
        </p>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:14px;color:${SLATE_600}; line-height:1.6;">
          Please contact the regional office immediately if you encounter any technical issues or require assistance with the submission process.
        </p>
        `,
        DANGER_RED,
      );
      const text = `[DOST Eastern Visayas] OVERDUE: 2nd Semestral Report\n\nProject: ${project.cestCode} - ${project.title}\nDeadline Passed: ${deadline}\n\nDear ${project.projectLeader},\n\nYour 2nd semestral report is overdue. Please submit immediately.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "LIQUIDATION_DUE": {
      const deadline = fmt(project.liquidationDueDate);
      const dostAmt = formatCurrency(project.dostFunding);
      const subject = `[OFFICIAL NOTICE] Liquidation Reminder — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Liquidation Reminder</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">The deadline for the liquidation of project funds is approaching.</p>

        ${calloutBox(WARNING_AMBER, "#fffbeb", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Liquidation Deadline</span><strong style="font-size:20px;">${deadline}</strong><br/><span style="font-size:13px; opacity:0.8;">Total Funding: <strong>${dostAmt}</strong></span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          This is to remind you to prepare and submit all required liquidation documents (AFR, Terminal Reports, PAR, LEP, etc.) for your CEST project by <strong>${deadline}</strong>.
          Proper liquidation is essential for maintaining project accountability and future funding eligibility.
        </p>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:14px;color:${SLATE_600};">If you require assistance with documentation, please contact your regional coordinator.</p>
        `,
        DOST_BLUE,
      );
      const text = `[DOST Eastern Visayas] Liquidation Reminder\n\nProject: ${project.cestCode} - ${project.title}\nLiquidation Deadline: ${deadline}\nDOST Funding: ${dostAmt}\n\nDear ${project.projectLeader},\n\nYour liquidation is due on ${deadline}. Please prepare all required documents.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "LIQUIDATION_OVERDUE": {
      const deadline = fmt(project.liquidationDueDate);
      const dostAmt = formatCurrency(project.dostFunding);
      const liqStatus = (project.liquidationStatus || "UNLIQUIDATED").replace(
        /_/g,
        " ",
      );
      const subject = `[URGENT] OVERDUE: Fund Liquidation — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${DANGER_RED};font-size:24px;font-weight:800;">Liquidation Overdue</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">The fund liquidation for your project is now overdue and requires immediate attention.</p>

        ${calloutBox(DANGER_RED, "#fef2f2", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Urgent Action Required</span><strong style="font-size:20px;">LIQUIDATION OVERDUE</strong><br/><span style="font-size:13px; opacity:0.8;">Status: <strong>${liqStatus}</strong> | Funding: <strong>${dostAmt}</strong></span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Our records show that the liquidation for your CEST project has not been completed.
          This matter is highly urgent. Please submit all outstanding documents to the regional office immediately to avoid administrative consequences.
        </p>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:14px;color:${DANGER_RED};font-weight:700; text-align:center; padding:16px; background:#fef2f2; border-radius:8px;">
          Failure to comply may result in the issuance of a Notice of Disallowance.
        </p>
        `,
        DANGER_RED,
      );
      const text = `[DOST Eastern Visayas] OVERDUE: Liquidation\n\nProject: ${project.cestCode} - ${project.title}\nDeadline Passed: ${deadline}\nLiquidation Status: ${liqStatus}\nDOST Funding: ${dostAmt}\n\nDear ${project.projectLeader},\n\nYour liquidation is overdue. Please submit documents immediately.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "TIMELINE_EXPIRY": {
      const endDate = fmt(project.projectEnd);
      const startDate = fmt(project.projectStart);
      const subject = `[OFFICIAL NOTICE] Project Timeline Expiry — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Project Timeline Notice</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">Your project's implementation period is nearing its scheduled completion date.</p>

        ${calloutBox(DOST_BLUE, "#f0f9ff", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Scheduled Completion</span><strong style="font-size:20px;">${endDate}</strong><br/><span style="font-size:13px; opacity:0.8;">Implementation started: ${startDate}</span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Please be advised that your project's implementation period is ending soon. To ensure a smooth project closure, please verify that:
        </p>
        <div style="background:${BG_LIGHT}; border-radius:8px; padding:24px; margin:20px 0;">
          <ul style="font-size:15px;color:${SLATE_800};line-height:1.8;padding-left:20px;margin:0;">
            <li style="margin-bottom:8px;">All planned project activities are completed</li>
            <li style="margin-bottom:8px;">Final technical reports are being prepared</li>
            <li style="margin-bottom:8px;">Project equipment is properly tagged and inventoried</li>
            <li>Donation documents are coordinated with PSTO</li>
          </ul>
        </div>

        ${projectInfoTable(project)}
        `,
        DOST_BLUE,
      );
      const text = `[DOST Eastern Visayas] Project Timeline Expiring\n\nProject: ${project.cestCode} - ${project.title}\nProject End Date: ${endDate}\n\nDear ${project.projectLeader},\n\nYour project's implementation period ends on ${endDate}. Please ensure all deliverables are completed.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "TIMELINE_EXPIRED": {
      const endDate = fmt(project.projectEnd);
      const subject = `[OFFICIAL NOTICE] Project Period Expired — ${project.cestCode}`;
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Project Period Expired</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">The scheduled implementation period for your project has now concluded.</p>

        ${calloutBox("#000000", "#f5f3ff", `<span style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:1px; opacity:0.8; display:block; margin-bottom:4px;">Project Status</span><strong style="font-size:20px;">COMPLETED / EXPIRED</strong><br/><span style="font-size:13px; opacity:0.8;">Completion Date: <strong>${endDate}</strong></span>`)}

        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Dear <strong>${project.projectLeader}</strong>,
        </p>
        <p style="font-size:16px;color:${SLATE_800};line-height:1.7;">
          Our records indicate that your project implementation period ended on <strong>${endDate}</strong>.
          Please coordinate with the regional office immediately to finalize project closure requirements, including terminal reports and asset turnover.
        </p>

        ${projectInfoTable(project)}
        `,
        "#000000",
      );
      const text = `[DOST Eastern Visayas] Project Timeline Expired\n\nProject: ${project.cestCode} - ${project.title}\nEnd Date: ${endDate}\n\nDear ${project.projectLeader},\n\nYour project implementation period has ended. Please coordinate with the regional office.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "GENERAL": {
      const subject = `[OFFICIAL NOTICE] Notification for Project — ${project.cestCode}`;
      const body =
        customMessage ||
        "This is an official notice from the CEST Monitoring Portal regarding your project.";
      const html = layout(
        `
        <h2 style="margin:0 0 12px;color:${SLATE_800};font-size:24px;font-weight:800;">Official Notification</h2>
        <p style="margin:0 0 24px;color:${SLATE_600};font-size:16px;line-height:1.6;">A new notice has been issued regarding your project implementation.</p>

        <div style="background:#ffffff;border:1px solid ${BORDER_COLOR};border-radius:8px;padding:32px;margin:24px 0; box-shadow:0 4px 12px -8px rgba(31,41,55,0.28);">
          <p style="margin:0;font-size:16px;color:${SLATE_800};line-height:1.8;white-space:pre-wrap;">${body}</p>
        </div>

        ${projectInfoTable(project)}

        <p style="margin-top:24px;font-size:13px;color:${SLATE_500}; text-align:center;">Please contact the regional office if you have any questions regarding this notice.</p>
        `,
        DOST_BLUE,
      );
      const text = `[DOST Eastern Visayas] Notice — ${project.cestCode}\n\nProject: ${project.cestCode} - ${project.title}\n\nDear ${project.projectLeader},\n\n${body}\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }

    case "TEST": {
      const subject = `[SYSTEM TEST] CEST Monitoring Portal Configuration`;
      const html = layout(
        `
        <div style="text-align:center;margin-bottom:32px;">
          <h1 style="margin:0;color:${SLATE_800};font-size:24px;font-weight:800;">System Verification</h1>
          <p style="margin:4px 0 0;color:${SLATE_500};font-size:14px;">CEST Monitoring Portal Email Configuration</p>
        </div>

        <div style="background:#ffffff;border:1px solid #000000;border-radius:12px;padding:32px;margin:24px 0;text-align:center;box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
          <h2 style="margin:0 0 12px;color:#000000;font-size:22px;font-weight:700;">Connection Successful</h2>
          <p style="margin:0;color:#000000;font-size:15px;line-height:1.6;opacity:0.95;">
            This is a verification message confirming that the email delivery system<br/>
            for the CEST Monitoring Portal is correctly configured and operational.
          </p>
        </div>

        <div style="background:#ffffff;border:1px solid ${BORDER_COLOR};border-radius:8px;padding:20px;margin:24px 0;">
          <h3 style="margin:0 0 12px;color:${SLATE_800};font-size:16px;font-weight:700;display:flex;align-items:center;">
            System Details
          </h3>
          <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
            <tr>
              <td style="padding:8px 0;color:${SLATE_500};width:100px;">Environment</td>
              <td style="padding:8px 0;color:${SLATE_800};font-weight:600;">Production Ready</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:${SLATE_500};">Timestamp</td>
              <td style="padding:8px 0;color:${SLATE_800};">${format(new Date(), "MMMM d, yyyy HH:mm:ss")}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:${SLATE_500};">System</td>
              <td style="padding:8px 0;color:${SLATE_800};">CEST M&E Portal v1.0</td>
            </tr>
          </table>
        </div>

        <p style="margin-top:32px;font-size:14px;color:${SLATE_600};text-align:center;line-height:1.6;">
          Official notifications can now be dispatched to stakeholders through this channel.
        </p>
        `,
        DOST_BLUE,
      );
      const text = `CEST NCO Test Email\n\nTAPS Handmade Garments and Fashion Enterprises\nCEST Monitoring Portal Test Message\n\nTest Email Successful\n\nThis is a test message from the CEST Monitoring Portal system.\nYour email configuration is working properly.\n\nMessage Details:\n- From: CEST NCO\n- Date: ${format(new Date(), "MMMM d, yyyy")}\n- System: CEST Monitoring Portal\n- Status: Operational\n\nSystem Ready for Use\n\nThis confirms that your email system is properly configured and ready to send official notifications to CEST project stakeholders.\n\nFor inquiries: info.cestnco@gmail.com`;
      return finish({ subject, html, text });
    }
  }
}

export function buildTestEmailWithLogo(
  logoContent?: Buffer | null,
  config: EmailTemplateConfig = DEFAULT_EMAIL_TEMPLATE_CONFIG,
): {
  subject: string;
  html: string;
  text: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType: string;
    cid: string;
  }>;
} {
  const subject = `[SYSTEM TEST] CEST Monitoring Portal — Verification`;

  const html = baseLayout(
    `
    <div style="text-align:center;margin-bottom:32px;">
      ${logoContent ? `<img src="cid:cest_logo" alt="CEST Logo" style="width:100px;height:auto;margin-bottom:20px;" />` : ""}
      <h1 style="margin:0;color:${SLATE_800};font-size:24px;font-weight:800;">Email System Test</h1>
      <p style="margin:4px 0 0;color:${SLATE_500};font-size:15px;">Verification message from the monitoring system</p>
    </div>

    <div style="background:${BG_LIGHT};border:1px solid ${BORDER_COLOR};border-radius:8px;padding:24px;margin:24px 0;">
      <h3 style="margin:0 0 12px;color:${SLATE_800};font-size:16px;font-weight:700;">Verification Details</h3>
      <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
        <tr>
          <td style="padding:8px 0;color:${SLATE_500};width:100px;">Status</td>
          <td style="padding:8px 0;color:#000000;font-weight:700;">${emailIcon("OK")}OPERATIONAL</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:${SLATE_500};">Timestamp</td>
          <td style="padding:8px 0;color:${SLATE_800};">${format(new Date(), "MMMM d, yyyy HH:mm:ss")}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:${SLATE_500};">Service</td>
          <td style="padding:8px 0;color:${SLATE_800};">CEST M&E Portal</td>
        </tr>
      </table>
    </div>

    <p style="margin-top:32px;font-size:14px;color:${SLATE_600};text-align:center;line-height:1.6;">
      This message confirms that the email delivery service is correctly configured<br/>
      to send official notifications to project leaders and stakeholders.
    </p>
    `,
    DOST_BLUE,
    config,
  );

  const text = `CEST Monitoring Portal Test Email\n\nVerification Successful\n\nStatus: OPERATIONAL\nDate: ${format(new Date(), "MMMM d, yyyy HH:mm:ss")}\nSystem: CEST Monitoring Portal\n\nThis confirms that your email system is properly configured.\n\nFor inquiries: info.cestnco@gmail.com`;

  const result = finishEmailTemplate({ subject, html, text }, config);

  if (logoContent) {
    return {
      ...result,
      attachments: [
        {
          filename: "cest_logo.png",
          content: logoContent,
          contentType: "image/png",
          cid: "cest_logo",
        },
      ],
    };
  }

  return result;
}

// Password reset email.

export function generatePasswordResetEmail(
  userName: string,
  resetLink: string,
  expiryMinutes: number = 60,
): { subject: string; html: string; text: string } {
  const subject = "CEST Portal — Password Reset Request";

  const expiryLabel =
    expiryMinutes >= 60 && expiryMinutes % 60 === 0
      ? `${expiryMinutes / 60} hour${expiryMinutes / 60 > 1 ? "s" : ""}`
      : `${expiryMinutes} minutes`;

  const html = baseLayout(
    `
    <!-- Greeting -->
    <h2 style="margin:0 0 8px;font-size:26px;font-weight:800;color:${SLATE_800};letter-spacing:-0.5px;">
      Password Reset Request
    </h2>
    <p style="margin:0 0 28px;font-size:15px;color:${SLATE_600};">
      We received a request to reset the password for your CEST Portal account.
    </p>

    <!-- User greeting -->
    <p style="margin:0 0 24px;font-size:15px;color:${SLATE_800};">
      Hello, <strong>${userName}</strong>,
    </p>

    <!-- Instructions -->
    <p style="margin:0 0 8px;font-size:14px;color:${SLATE_600};line-height:1.7;">
      Click the button below to choose a new password. This link is single-use and
      will expire in <strong style="color:${SLATE_800};">${expiryLabel}</strong>.
    </p>

    ${portalButton(resetLink, "Reset My Password")}

    <!-- Security notice -->
    <div style="margin:28px 0;background:#fefce8;border:1px solid #fde68a;border-radius:8px;padding:16px 20px;">
      <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#000000;text-transform:uppercase;letter-spacing:0.5px;">
        ${emailIcon("!")}Security Notice
      </p>
      <p style="margin:0;font-size:13px;color:#000000;line-height:1.7;">
        If you did <strong>not</strong> request this password reset, please ignore this email.
        Your password will remain unchanged. No action is required on your part.
      </p>
    </div>

    <!-- Fallback link -->
    <div style="margin:24px 0;background:${BG_LIGHT};border:1px solid ${BORDER_COLOR};border-radius:8px;padding:16px 20px;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:${SLATE_500};text-transform:uppercase;letter-spacing:0.5px;">
        Button not working?
      </p>
      <p style="margin:0;font-size:12px;color:${SLATE_600};line-height:1.7;">
        Copy and paste the link below into your browser:
      </p>
      <p style="margin:8px 0 0;font-size:11px;color:${DOST_BLUE};word-break:break-all;font-family:monospace;">
        ${resetLink}
      </p>
    </div>

    <!-- Expiry reminder -->
    <p style="margin:0;font-size:13px;color:${SLATE_500};line-height:1.7;text-align:center;">
      This link expires in <strong>${expiryLabel}</strong> from the time it was sent.<br/>
      After expiry, you will need to submit a new password reset request.
    </p>
    `,
    DOST_BLUE,
  );

  const text = [
    `Password Reset Request — CEST Portal`,
    ``,
    `Hello ${userName},`,
    ``,
    `We received a request to reset the password for your CEST Portal account.`,
    ``,
    `To reset your password, visit the link below:`,
    resetLink,
    ``,
    `This link will expire in ${expiryLabel}.`,
    ``,
    `If you did not request a password reset, please ignore this email.`,
    `Your password will remain unchanged.`,
    ``,
    `—`,
    `CEST RPMO Team`,
    `Monitoring and Evaluation Unit`,
    `${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}`,
    `info.cestnco@gmail.com`,
  ].join("\n");

  return { subject, html, text };
}

export function generateLoginVerificationCodeEmail(
  userName: string,
  verificationCode: string,
  expiryMinutes: number,
  includeSignatureImage: boolean = true,
): {
  subject: string;
  html: string;
  text: string;
  attachments?: Array<{
    filename: string;
    path?: string;
    content?: Buffer;
    contentType?: string;
    cid?: string;
  }>;
} {
  const subject = "CEST Portal Login Verification Code";

  const html = `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#ffffff;color:#000000;font-family:Arial,'Segoe UI',sans-serif;font-size:14px;line-height:1.6;">
  <div style="max-width:640px;margin:0 auto;">
    <p style="margin:0 0 16px;">Dear ${userName},</p>
    <p style="margin:0 0 16px;">
      Good day.
    </p>
    <p style="margin:0 0 16px;">
      This is an official message from the Community Empowerment thru Science and Technology (CEST) National Coordinating Office.
      Please use the verification code below to continue signing in to the CEST Portal.
    </p>
    <p style="margin:24px 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#000000;">
      Verification Code
    </p>
    <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#000000;font-family:'Courier New',monospace;">
      ${verificationCode}
    </p>
    <p style="margin:0 0 16px;">
      This code is valid for ${expiryMinutes} minutes and may only be used once.
    </p>
    <p style="margin:0 0 16px;">
      If you did not attempt to sign in, please disregard this email.
    </p>
    <p style="margin:0 0 16px;">
      Best regards,
    </p>
    ${
      includeSignatureImage
        ? `<p style="margin:0;">
      <img src="cid:cest_email_signature" alt="CEST email signature" style="display:block;max-width:100%;width:560px;height:auto;border:0;" />
    </p>`
        : `<p style="margin:0;color:#000000;">
      Community Empowerment thru Science and Technology (CEST)<br/>
      National Coordinating Office<br/>
      ${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}<br/>
      Government Center, Candahug, Palo, Leyte 6501<br/>
      09688644350 / 09919003379<br/>
      cestnco@gmail.com
    </p>`
    }
  </div>
</body>
</html>
`;

  const text = [
    "CEST Portal Login Verification Code",
    "",
    `Dear ${userName},`,
    "",
    "Good day.",
    "",
    "This is an official message from the Community Empowerment thru Science and Technology (CEST) National Coordinating Office.",
    "Please use the verification code below to continue signing in to the CEST Portal.",
    "",
    `Verification Code: ${verificationCode}`,
    "",
    `This code is valid for ${expiryMinutes} minutes and may only be used once.`,
    "If you did not attempt to sign in, please disregard this email.",
    "",
    "Best regards,",
    "Community Empowerment thru Science and Technology (CEST)",
    "National Coordinating Office",
    `${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}`,
    "Government Center, Candahug, Palo, Leyte 6501",
    "09688644350 / 09919003379",
    "cestnco@gmail.com",
  ].join("\n");

  return { subject, html, text };
}
