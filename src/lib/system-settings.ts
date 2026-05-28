import crypto from "crypto";
import {
  CASH_PROGRAM_SIGNATORIES_SETTING_KEY,
  serializeCashProgramSignatoryMap,
  createDefaultCashProgramSignatoryMap,
} from "@/lib/cash-program-config";
import { PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY } from "@/config/checklist-templates";
import {
  DEFAULT_GIA_RPMO_EVALUATION_SIGNATORIES,
  GIA_RPMO_EVALUATION_SIGNATORY_SETTINGS,
} from "@/lib/gia-rpmo-evaluation-form";
import {
  DEFAULT_LIQUIDATION_DOCUMENT_LETTER_SIGNATORY,
  LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS,
} from "@/lib/liquidation-document-letter";
import { isDatabaseConnectionError } from "@/lib/db-errors";
import {
  LETTERHEAD_DEPARTMENT,
  LETTERHEAD_REGION,
  LETTERHEAD_REPUBLIC,
} from "@/lib/letterhead";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export type SystemSettingInputType =
  | "text"
  | "password"
  | "number"
  | "boolean"
  | "textarea";
export type SystemSettingSource = "override" | "env" | "unset";

export interface SystemSettingDefinition {
  key: string;
  label: string;
  description: string;
  group: string;
  inputType: SystemSettingInputType;
  isSecret: boolean;
  placeholder?: string;
  defaultValue?: string;
}

export interface SystemSettingGroup {
  id: string;
  title: string;
  description: string;
  settings: SystemSettingDefinition[];
}

export interface PublicSystemSetting extends SystemSettingDefinition {
  value: string;
  maskedValue: string | null;
  hasOverride: boolean;
  hasEffectiveValue: boolean;
  source: SystemSettingSource;
  updatedAt: string | null;
  updatedBy: string | null;
}

const ENCRYPTED_PREFIX = "enc:v1:";
const CACHE_TTL_MS = 30_000;
const ENCRYPTION_KEY_PLACEHOLDER_PATTERN =
  /generate|your-|change-me|placeholder|secret-key-here/i;
const MIN_ENCRYPTION_SECRET_LENGTH = 32;
const RUNTIME_CONTROL_SETTING_KEYS = new Set(["LOGIN_PIN_ENABLED"]);

const configurableEmailTemplates = [
  ["SEMESTRAL_DUE", "1st Semestral Report - Upcoming Deadline"],
  ["SEMESTRAL_OVERDUE", "1st Semestral Report - Overdue"],
  ["SEMESTRAL_REPORTING_DUE", "2nd Semestral Report - Upcoming Deadline"],
  ["SEMESTRAL_REPORTING_OVERDUE", "2nd Semestral Report - Overdue"],
  ["LIQUIDATION_DUE", "Liquidation - Upcoming Deadline"],
  ["LIQUIDATION_OVERDUE", "Liquidation - Overdue"],
  ["LIQUIDATION_STATUS_UPDATE", "Liquidation - Status Update"],
  ["TIMELINE_EXPIRY", "Project Timeline - Expiring Soon"],
  ["TIMELINE_EXPIRED", "Project Timeline - Expired"],
  ["QUARTERLY_REPORT_REMINDER", "Quarterly Report - Reminder"],
  ["QUARTERLY_REPORT_URGENT", "Quarterly Report - Urgent"],
  ["GENERAL", "General Notification"],
] as const;

const emailTemplateContentSettings: SystemSettingDefinition[] =
  configurableEmailTemplates.flatMap(([type, label]) => [
    {
      key: `EMAIL_TEMPLATE_${type}_SUBJECT`,
      label: `${label} Subject`,
      description:
        "Optional subject override. Supports placeholders such as {{cestCode}}, {{title}}, {{projectLeader}}, {{deadline}}, {{quarter}}, and {{year}}.",
      group: "email_templates",
      inputType: "text",
      isSecret: false,
    },
    {
      key: `EMAIL_TEMPLATE_${type}_BODY`,
      label: `${label} Body`,
      description:
        "Optional body override. Plain text is converted to email paragraphs; HTML is also supported. Supports the same placeholders as the subject.",
      group: "email_templates",
      inputType: "textarea",
      isSecret: false,
    },
  ]);

const settingGroups: SystemSettingGroup[] = [
  {
    id: "platform",
    title: "Platform",
    description: "Portal availability and sign-in controls.",
    settings: [
      {
        key: "PLATFORM_MAINTENANCE_MODE",
        label: "Maintenance Mode",
        description:
          "Temporarily show a maintenance screen to regular users while administrators keep access.",
        group: "platform",
        inputType: "boolean",
        isSecret: false,
        defaultValue: "false",
      },
      {
        key: "LOGIN_PIN_ENABLED",
        label: "Login PIN Verification",
        description:
          "Require the emailed 6-digit verification PIN after users enter their email and password.",
        group: "platform",
        inputType: "boolean",
        isSecret: false,
        defaultValue: "true",
      },
    ],
  },
  {
    id: "email_templates",
    title: "Email Templates",
    description:
      "Official email branding, signature, footer, and preview values used by outbound messages.",
    settings: [
      {
        key: "EMAIL_TEMPLATE_REPUBLIC_LABEL",
        label: "Republic Label",
        description: "Top line shown in the government email header.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: LETTERHEAD_REPUBLIC,
        defaultValue: LETTERHEAD_REPUBLIC,
      },
      {
        key: "EMAIL_TEMPLATE_DEPARTMENT_NAME",
        label: "Department Name",
        description: "Primary agency name shown in the header.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: LETTERHEAD_DEPARTMENT,
        defaultValue: LETTERHEAD_DEPARTMENT,
      },
      {
        key: "EMAIL_TEMPLATE_REGIONAL_OFFICE",
        label: "Regional Office",
        description:
          "Regional office or operating unit shown under the agency name.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: LETTERHEAD_REGION,
        defaultValue: LETTERHEAD_REGION,
      },
      {
        key: "EMAIL_TEMPLATE_SYSTEM_NAME",
        label: "System Name",
        description: "System or portal name shown in the footer.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "CEST Monitoring Portal",
      },
      {
        key: "EMAIL_TEMPLATE_SIGNOFF",
        label: "Sign-off Line",
        description: "Formal closing used before the signature.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "Very truly yours,",
      },
      {
        key: "EMAIL_TEMPLATE_SIGNATURE_NAME",
        label: "Signature Name",
        description: "Name or office shown in the text signature fallback.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "CEST RPMO Team",
      },
      {
        key: "EMAIL_TEMPLATE_SIGNATURE_TITLE",
        label: "Signature Title",
        description:
          "Position, section, or unit shown under the signature name.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "Monitoring and Evaluation Unit",
      },
      {
        key: "EMAIL_TEMPLATE_USE_SIGNATURE_IMAGE",
        label: "Use Signature Image",
        description:
          "Embed the official public/email_signature.png image in supported templates.",
        group: "email_templates",
        inputType: "boolean",
        isSecret: false,
      },
      {
        key: "EMAIL_TEMPLATE_FOOTER_OFFICE",
        label: "Footer Office",
        description: "Office name shown in the email footer.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: `${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}`,
        defaultValue: `${LETTERHEAD_DEPARTMENT} - ${LETTERHEAD_REGION}`,
      },
      {
        key: "EMAIL_TEMPLATE_FOOTER_ADDRESS",
        label: "Footer Address",
        description: "Office address shown in the email footer.",
        group: "email_templates",
        inputType: "textarea",
        isSecret: false,
        placeholder: "Government Center, Candahug, Palo, Leyte 6501",
      },
      {
        key: "EMAIL_TEMPLATE_CONTACT_EMAIL",
        label: "Contact Email",
        description: "Email address shown in the footer and text fallback.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "info.cestnco@gmail.com",
      },
      {
        key: "EMAIL_TEMPLATE_CONTACT_PHONE",
        label: "Contact Phone",
        description: "Phone numbers shown in the footer and text fallback.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "09688644350 / 09919003379",
      },
      {
        key: "EMAIL_TEMPLATE_SUBJECT_PREFIX",
        label: "Subject Prefix",
        description:
          "Optional prefix added to all configured template subjects.",
        group: "email_templates",
        inputType: "text",
        isSecret: false,
        placeholder: "[DOST Eastern Visayas]",
      },
      ...emailTemplateContentSettings,
    ],
  },
  {
    id: "checklist_templates",
    title: "Checklist Templates",
    description: "Runtime checklist definitions used by checklist workspaces.",
    settings: [
      {
        key: PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY,
        label: "Project Requirement Checklist Template",
        description:
          "JSON definition for project requirement checklist sections and items.",
        group: "checklist_templates",
        inputType: "textarea",
        isSecret: false,
      },
      ...GIA_RPMO_EVALUATION_SIGNATORY_SETTINGS.map((setting) => ({
        key: setting.key,
        label: setting.label,
        description: setting.description,
        group: "checklist_templates",
        inputType: "text" as const,
        isSecret: false,
        defaultValue: DEFAULT_GIA_RPMO_EVALUATION_SIGNATORIES[setting.field],
      })),
      ...LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS.map((setting) => ({
        key: setting.key,
        label: setting.label,
        description: setting.description,
        group: "checklist_templates",
        inputType: "text" as const,
        isSecret: false,
        defaultValue:
          DEFAULT_LIQUIDATION_DOCUMENT_LETTER_SIGNATORY[setting.field],
      })),
    ],
  },
  {
    id: "cash_program_setup",
    title: "Cash Program Setup",
    description: "Default signatories used by Cash Program PDF exports.",
    settings: [
      {
        key: CASH_PROGRAM_SIGNATORIES_SETTING_KEY,
        label: "Cash Program Signatories by Province",
        description:
          "JSON configuration for Cash Program PDF signatories per province or office.",
        group: "cash_program_setup",
        inputType: "textarea" as const,
        isSecret: false,
        defaultValue: serializeCashProgramSignatoryMap(
          createDefaultCashProgramSignatoryMap(),
        ),
      },
    ],
  },
];

const platformSettingsGroup = settingGroups.find(
  (group) => group.id === "platform",
);

export const SYSTEM_SETTING_GROUPS = settingGroups;
export const SYSTEM_SETTINGS_PAGE_GROUPS: SystemSettingGroup[] = [
  ...(platformSettingsGroup ? [platformSettingsGroup] : []),
];
export const SYSTEM_SETTING_DEFINITIONS = settingGroups.flatMap(
  (group) => group.settings,
);
export const SYSTEM_SETTING_KEYS = SYSTEM_SETTING_DEFINITIONS.map(
  (setting) => setting.key,
);

const definitionByKey = new Map(
  SYSTEM_SETTING_DEFINITIONS.map((setting) => [setting.key, setting]),
);

let settingsCache: { expiresAt: number; values: Map<string, string> } | null =
  null;

function getEncryptionSecret(): string {
  const dedicatedSecret = process.env.SYSTEM_SETTINGS_ENCRYPTION_KEY;
  if (dedicatedSecret) {
    if (
      dedicatedSecret.length < MIN_ENCRYPTION_SECRET_LENGTH ||
      ENCRYPTION_KEY_PLACEHOLDER_PATTERN.test(dedicatedSecret)
    ) {
      throw new Error(
        "SYSTEM_SETTINGS_ENCRYPTION_KEY must be a non-placeholder secret with at least 32 characters.",
      );
    }

    return dedicatedSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SYSTEM_SETTINGS_ENCRYPTION_KEY is required to store secret settings in production.",
    );
  }

  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "development-system-settings-key"
  );
}

function getEncryptionKey(): Buffer {
  return crypto.createHash("sha256").update(getEncryptionSecret()).digest();
}

function encryptValue(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${ENCRYPTED_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

function decryptValue(value: string | null | undefined): string {
  if (!value) return "";
  if (!value.startsWith(ENCRYPTED_PREFIX)) return value;

  const payload = value.slice(ENCRYPTED_PREFIX.length);
  const [ivText, tagText, encryptedText] = payload.split(":");
  if (!ivText || !tagText || !encryptedText) return "";

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivText, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

function serializeValue(key: string, value: string): string {
  const definition = definitionByKey.get(key);
  return definition?.isSecret ? encryptValue(value) : value;
}

function maskValue(value: string): string {
  if (!value) return "";
  if (value.length <= 4) return "****";
  return `****${value.slice(-4)}`;
}

function normalizeBooleanValue(value: string): string {
  const normalized = value.trim().toLowerCase();
  return ["1", "true", "yes", "on"].includes(normalized) ? "true" : "false";
}

function normalizeSettingValue(
  definition: SystemSettingDefinition,
  value: string,
): string {
  if (definition.inputType === "boolean") return normalizeBooleanValue(value);
  return value.trim();
}

function isMissingSettingsTableError(error: unknown): boolean {
  const maybeError = error as { code?: string; message?: string };
  return (
    maybeError?.code === "P2021" ||
    Boolean(
      maybeError?.message?.includes("SystemSetting") &&
        maybeError.message.includes("does not exist"),
    )
  );
}

function isSettingsReadFallbackError(error: unknown): boolean {
  const maybeError = error as { code?: string; name?: string };
  return (
    isMissingSettingsTableError(error) ||
    isDatabaseConnectionError(error) ||
    maybeError?.code === "P1000" ||
    maybeError?.code === "P1001" ||
    maybeError?.code === "P1002" ||
    maybeError?.code === "P2022" ||
    maybeError?.name === "PrismaClientKnownRequestError" ||
    maybeError?.name === "PrismaClientInitializationError"
  );
}

function getSettingsReadFallbackLogContext(error: unknown) {
  const maybeError = error as { code?: string; message?: string };
  return {
    code: maybeError?.code,
    message: maybeError?.message,
  };
}

async function loadOverrideMap(
  options: { bypassCache?: boolean } = {},
): Promise<Map<string, string>> {
  const now = Date.now();
  if (!options.bypassCache && settingsCache && settingsCache.expiresAt > now) {
    return settingsCache.values;
  }

  let rows: Array<{ key: string; value: string | null }> = [];
  try {
    rows = await prisma.systemSetting.findMany({
      where: { key: { in: SYSTEM_SETTING_KEYS } },
      select: { key: true, value: true },
    });
  } catch (error) {
    if (!isSettingsReadFallbackError(error)) throw error;

    logger.warn(
      "System setting overrides unavailable; falling back to environment values",
      getSettingsReadFallbackLogContext(error),
    );
  }

  const values = new Map<string, string>();
  for (const row of rows) {
    values.set(row.key, decryptValue(row.value));
  }

  settingsCache = {
    expiresAt: now + CACHE_TTL_MS,
    values,
  };

  return values;
}

export function invalidateSystemSettingsCache() {
  settingsCache = null;
}

export async function getSystemSettingValue(key: string): Promise<string> {
  const definition = definitionByKey.get(key);
  if (!definition) return process.env[key] ?? "";

  const overrides = await loadOverrideMap({
    bypassCache: RUNTIME_CONTROL_SETTING_KEYS.has(key),
  });
  const override = overrides.get(key);
  if (override !== undefined) return override;

  return process.env[key] ?? definition.defaultValue ?? "";
}

export async function getSystemSettingValues(
  keys: string[],
): Promise<Record<string, string>> {
  const hasDatabaseBackedKey = keys.some((key) => definitionByKey.has(key));
  const hasRuntimeControlKey = keys.some((key) =>
    RUNTIME_CONTROL_SETTING_KEYS.has(key),
  );
  const overrides = hasDatabaseBackedKey
    ? await loadOverrideMap({ bypassCache: hasRuntimeControlKey })
    : new Map<string, string>();

  return keys.reduce<Record<string, string>>((acc, key) => {
    acc[key] =
      overrides.get(key) ??
      process.env[key] ??
      definitionByKey.get(key)?.defaultValue ??
      "";
    return acc;
  }, {});
}

export async function getBooleanSystemSettingValue(
  key: string,
  defaultValue = false,
): Promise<boolean> {
  const value = await getSystemSettingValue(key);
  if (!value) return defaultValue;
  return normalizeBooleanValue(value) === "true";
}

export async function isMaintenanceModeEnabled(): Promise<boolean> {
  return getBooleanSystemSettingValue("PLATFORM_MAINTENANCE_MODE", false);
}

export async function isLoginPinEnabled(): Promise<boolean> {
  return getBooleanSystemSettingValue("LOGIN_PIN_ENABLED", true);
}

export async function getAuthRuntimeSettings(): Promise<{
  loginPinEnabled: boolean;
  maintenanceModeEnabled: boolean;
}> {
  const values = await getSystemSettingValues([
    "LOGIN_PIN_ENABLED",
    "PLATFORM_MAINTENANCE_MODE",
  ]);

  return {
    loginPinEnabled: normalizeBooleanValue(values.LOGIN_PIN_ENABLED) === "true",
    maintenanceModeEnabled:
      normalizeBooleanValue(values.PLATFORM_MAINTENANCE_MODE) === "true",
  };
}

export async function getPublicSystemSettings(
  keys: string[] = SYSTEM_SETTING_KEYS,
): Promise<PublicSystemSetting[]> {
  const requestedKeys = new Set(keys.filter((key) => definitionByKey.has(key)));
  const definitions = SYSTEM_SETTING_DEFINITIONS.filter((definition) =>
    requestedKeys.has(definition.key),
  );
  const bypassCache = definitions.some((definition) =>
    RUNTIME_CONTROL_SETTING_KEYS.has(definition.key),
  );

  let rows: Array<{
    key: string;
    value: string | null;
    updatedAt: Date;
    updatedBy: string | null;
  }> = [];

  if (definitions.length > 0) {
    try {
      if (bypassCache) {
        invalidateSystemSettingsCache();
      }

      rows = await prisma.systemSetting.findMany({
        where: { key: { in: definitions.map((definition) => definition.key) } },
        select: {
          key: true,
          value: true,
          updatedAt: true,
          updatedBy: true,
        },
      });
    } catch (error) {
      if (!isSettingsReadFallbackError(error)) throw error;

      logger.warn(
        "Public system settings overrides unavailable; falling back to environment values",
        getSettingsReadFallbackLogContext(error),
      );
    }
  }

  const overrideRows = new Map(rows.map((row) => [row.key, row]));

  return definitions.map((definition) => {
    const row = overrideRows.get(definition.key);
    const overrideValue = row ? decryptValue(row.value) : "";
    const envValue = process.env[definition.key] ?? "";
    const effectiveValue = row
      ? overrideValue
      : envValue || definition.defaultValue || "";
    const source: SystemSettingSource = row
      ? "override"
      : envValue
        ? "env"
        : "unset";

    return {
      ...definition,
      value: definition.isSecret ? "" : effectiveValue,
      maskedValue:
        definition.isSecret && effectiveValue
          ? maskValue(effectiveValue)
          : null,
      hasOverride: Boolean(row),
      hasEffectiveValue: Boolean(effectiveValue),
      source,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      updatedBy: row?.updatedBy ?? null,
    };
  });
}

export async function upsertSystemSettings(
  updates: Record<string, string>,
  updatedBy?: string | null,
): Promise<void> {
  const entries = Object.entries(updates).filter(([key]) =>
    definitionByKey.has(key),
  );
  if (entries.length === 0) return;

  await prisma.$transaction(
    entries.map(([key, rawValue]) => {
      const definition = definitionByKey.get(key)!;
      const value = normalizeSettingValue(definition, rawValue);

      return prisma.systemSetting.upsert({
        where: { key },
        create: {
          key,
          value: serializeValue(key, value),
          isSecret: definition.isSecret,
          updatedBy,
        },
        update: {
          value: serializeValue(key, value),
          isSecret: definition.isSecret,
          updatedBy,
        },
      });
    }),
  );

  invalidateSystemSettingsCache();
}

export async function clearSystemSettingOverrides(
  keys: string[],
): Promise<void> {
  const allowedKeys = keys.filter((key) => definitionByKey.has(key));
  if (allowedKeys.length === 0) return;

  await prisma.systemSetting.deleteMany({
    where: { key: { in: allowedKeys } },
  });

  invalidateSystemSettingsCache();
}
