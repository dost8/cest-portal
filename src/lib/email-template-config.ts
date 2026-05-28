import {
  DEFAULT_EMAIL_TEMPLATE_CONFIG,
  applyEmailTemplateSubjectPrefix,
  buildCustomEmailTemplate,
  buildEmailTemplate,
  buildTestEmailWithLogo,
  getEmailTemplateTokens,
  renderEmailTemplateString,
  type EmailTemplateConfig,
  type EmailTemplateType,
  type LiquidationStatusEmailData,
  type ProjectEmailData,
  type QuarterlyReportEmailData,
} from "@/lib/email-templates";
import {
  LETTERHEAD_DEPARTMENT,
  LETTERHEAD_REGION,
  LETTERHEAD_REPUBLIC,
} from "@/lib/letterhead";
import {
  CONFIGURABLE_EMAIL_TEMPLATE_TYPES,
  EMAIL_TEMPLATE_CONTENT_SETTING_KEYS,
  getEmailTemplateBodySettingKey,
  getEmailTemplateSubjectSettingKey,
} from "@/lib/email-template-keys";
import { getSystemSettingValues } from "@/lib/system-settings";

export {
  CONFIGURABLE_EMAIL_TEMPLATE_TYPES,
  EMAIL_TEMPLATE_CONTENT_SETTING_KEYS,
  getEmailTemplateBodySettingKey,
  getEmailTemplateSubjectSettingKey,
};

export const EMAIL_TEMPLATE_SETTING_KEYS = [
  "EMAIL_TEMPLATE_REPUBLIC_LABEL",
  "EMAIL_TEMPLATE_DEPARTMENT_NAME",
  "EMAIL_TEMPLATE_REGIONAL_OFFICE",
  "EMAIL_TEMPLATE_SYSTEM_NAME",
  "EMAIL_TEMPLATE_SIGNOFF",
  "EMAIL_TEMPLATE_SIGNATURE_NAME",
  "EMAIL_TEMPLATE_SIGNATURE_TITLE",
  "EMAIL_TEMPLATE_FOOTER_OFFICE",
  "EMAIL_TEMPLATE_FOOTER_ADDRESS",
  "EMAIL_TEMPLATE_CONTACT_EMAIL",
  "EMAIL_TEMPLATE_CONTACT_PHONE",
  "EMAIL_TEMPLATE_SUBJECT_PREFIX",
  "EMAIL_TEMPLATE_USE_SIGNATURE_IMAGE",
  ...EMAIL_TEMPLATE_CONTENT_SETTING_KEYS,
] as const;

type EmailTemplateSettingKey = (typeof EMAIL_TEMPLATE_SETTING_KEYS)[number];

export type EmailTemplateSettingValues = Partial<
  Record<EmailTemplateSettingKey, string>
>;

function pick(value: string | undefined, fallback: string) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

function pickLetterhead(value: string | undefined, fallback: string) {
  const picked = pick(value, fallback);
  const normalized = picked.toLowerCase();

  if (normalized === "republic of the philippines") return LETTERHEAD_REPUBLIC;
  if (normalized === "department of science and technology")
    return LETTERHEAD_DEPARTMENT;
  if (normalized === "regional office no. viii") return LETTERHEAD_REGION;
  if (
    normalized ===
    "department of science and technology - regional office no. viii"
  ) {
    return `${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}`;
  }

  return picked;
}

function normalizeBoolean(value: string | undefined, fallback: boolean) {
  if (!value) return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

export function resolveEmailTemplateConfig(
  values: EmailTemplateSettingValues = {},
): EmailTemplateConfig {
  return {
    republicLabel: pickLetterhead(
      values.EMAIL_TEMPLATE_REPUBLIC_LABEL,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.republicLabel,
    ),
    departmentName: pickLetterhead(
      values.EMAIL_TEMPLATE_DEPARTMENT_NAME,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.departmentName,
    ),
    regionalOfficeName: pickLetterhead(
      values.EMAIL_TEMPLATE_REGIONAL_OFFICE,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.regionalOfficeName,
    ),
    systemName: pick(
      values.EMAIL_TEMPLATE_SYSTEM_NAME,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.systemName,
    ),
    signoffLine: pick(
      values.EMAIL_TEMPLATE_SIGNOFF,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.signoffLine,
    ),
    signatureName: pick(
      values.EMAIL_TEMPLATE_SIGNATURE_NAME,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.signatureName,
    ),
    signatureTitle: pick(
      values.EMAIL_TEMPLATE_SIGNATURE_TITLE,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.signatureTitle,
    ),
    footerOfficeName: pickLetterhead(
      values.EMAIL_TEMPLATE_FOOTER_OFFICE,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.footerOfficeName,
    ),
    footerAddress: pick(
      values.EMAIL_TEMPLATE_FOOTER_ADDRESS,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.footerAddress,
    ),
    contactEmail: pick(
      values.EMAIL_TEMPLATE_CONTACT_EMAIL,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.contactEmail,
    ),
    contactPhone: pick(
      values.EMAIL_TEMPLATE_CONTACT_PHONE,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.contactPhone,
    ),
    subjectPrefix:
      values.EMAIL_TEMPLATE_SUBJECT_PREFIX?.trim() ||
      DEFAULT_EMAIL_TEMPLATE_CONFIG.subjectPrefix,
    useSignatureImage: normalizeBoolean(
      values.EMAIL_TEMPLATE_USE_SIGNATURE_IMAGE,
      DEFAULT_EMAIL_TEMPLATE_CONFIG.useSignatureImage,
    ),
  };
}

export async function getEmailTemplateConfig() {
  const values = await getSystemSettingValues([...EMAIL_TEMPLATE_SETTING_KEYS]);
  return resolveEmailTemplateConfig(values as EmailTemplateSettingValues);
}

export async function buildConfiguredEmailTemplate(
  type: EmailTemplateType,
  data:
    | ProjectEmailData
    | QuarterlyReportEmailData
    | LiquidationStatusEmailData,
  customMessage?: string,
) {
  const values = await getSystemSettingValues([...EMAIL_TEMPLATE_SETTING_KEYS]);
  const config = resolveEmailTemplateConfig(
    values as EmailTemplateSettingValues,
  );
  const baseTemplate = buildEmailTemplate(type, data, customMessage, config);
  const subjectOverride =
    values[getEmailTemplateSubjectSettingKey(type)]?.trim();
  const bodyOverride = values[getEmailTemplateBodySettingKey(type)]?.trim();

  if (bodyOverride) {
    return buildCustomEmailTemplate(
      type,
      data,
      subjectOverride || baseTemplate.subject,
      bodyOverride,
      config,
      customMessage,
    );
  }

  if (subjectOverride) {
    const tokens = getEmailTemplateTokens(type, data, customMessage);
    return {
      ...baseTemplate,
      subject: applyEmailTemplateSubjectPrefix(
        renderEmailTemplateString(subjectOverride, tokens),
        config,
      ),
    };
  }

  return baseTemplate;
}

export async function buildConfiguredTestEmail(logoContent?: Buffer | null) {
  const config = await getEmailTemplateConfig();
  return buildTestEmailWithLogo(logoContent, config);
}

export function getSampleEmailTemplateData(type: EmailTemplateType) {
  if (
    type === "QUARTERLY_REPORT_REMINDER" ||
    type === "QUARTERLY_REPORT_URGENT"
  ) {
    return {
      quarter: "Q2",
      year: new Date().getFullYear(),
      deadline: "June 30, " + new Date().getFullYear(),
      daysRemaining: 7,
    } satisfies QuarterlyReportEmailData;
  }

  if (type === "LIQUIDATION_STATUS_UPDATE") {
    return {
      projectName: "CEST Livelihood Support Project",
      oldStatus: "For liquidation",
      newStatus: "Submitted for review",
      userName: "RPMO Monitoring Officer",
      province: "Leyte",
      timestamp: "April 26, 2026 10:30 AM",
    } satisfies LiquidationStatusEmailData;
  }

  return {
    cestCode: "CEST-2026-001",
    title:
      "Community Empowerment thru Science and Technology Livelihood Project",
    implementingAgency: "Provincial Science and Technology Office - Leyte",
    projectLeader: "Juan Dela Cruz",
    projectLeaderEmail: "project.leader@example.gov.ph",
    agencyEmail: "agency@example.gov.ph",
    province: "LEYTE",
    status: "ONGOING",
    liquidationStatus: "FOR_LIQUIDATION",
    semestralDeadline: "2026-06-30T00:00:00.000Z",
    semestralReportingDeadline: "2026-12-31T00:00:00.000Z",
    liquidationDueDate: "2026-08-15T00:00:00.000Z",
    projectStart: "2026-01-15T00:00:00.000Z",
    projectEnd: "2026-12-15T00:00:00.000Z",
    dostFunding: 750000,
    amountLiquidated: 250000,
  } satisfies ProjectEmailData;
}

export function buildEmailTemplatePreview(
  type: EmailTemplateType,
  values: EmailTemplateSettingValues = {},
  customMessage?: string,
) {
  const config = resolveEmailTemplateConfig(values);
  const data = getSampleEmailTemplateData(type);
  const baseTemplate = buildEmailTemplate(type, data, customMessage, config);
  const subjectOverride =
    values[getEmailTemplateSubjectSettingKey(type)]?.trim();
  const bodyOverride = values[getEmailTemplateBodySettingKey(type)]?.trim();

  if (bodyOverride) {
    return buildCustomEmailTemplate(
      type,
      data,
      subjectOverride || baseTemplate.subject,
      bodyOverride,
      config,
      customMessage,
    );
  }

  if (subjectOverride) {
    const tokens = getEmailTemplateTokens(type, data, customMessage);
    return {
      ...baseTemplate,
      subject: applyEmailTemplateSubjectPrefix(
        renderEmailTemplateString(subjectOverride, tokens),
        config,
      ),
    };
  }

  return baseTemplate;
}

export function prepareEmailPreviewHtml(html: string) {
  return html
    .replace(/cid:cest_email_signature/g, "/email_signature.png")
    .replace(/cid:dost_logo/g, "/logo_cover.png")
    .replace(/cid:bagong_pilipinas_logo/g, "/bagong_pilipinas.png")
    .replace(/cid:cest_logo/g, "/cest_logo.png");
}
