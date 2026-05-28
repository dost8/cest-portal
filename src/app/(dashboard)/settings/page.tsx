/** Settings Page */
import { redirect } from "next/navigation";
import { CashProgramSetupClient } from "@/components/admin/cash-program-setup-client";
import { ChecklistTemplateSettingsClient } from "@/components/admin/checklist-template-settings-client";
import { EmailTemplateSettingsClient } from "@/components/admin/email-template-settings-client";
import { SystemSettingsClient } from "@/components/admin/system-settings-client";
import { QuarterlyReportConfigClient } from "@/components/quarterly-reports/quarterly-report-config-client";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import {
  CASH_PROGRAM_SIGNATORIES_SETTING_KEY,
  parseCashProgramSignatoryMap,
} from "@/lib/cash-program-config";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import {
  getDatabaseErrorLogContext,
  isDatabaseConnectionError,
} from "@/lib/db-errors";
import {
  GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS,
  resolveGiaRpmoEvaluationSignatories,
} from "@/lib/gia-rpmo-evaluation-form";
import {
  LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS,
  resolveLiquidationDocumentLetterSignatory,
} from "@/lib/liquidation-document-letter";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  getCustomReportDefinitions,
  getElcacReportOptions,
  getFourPsOptions,
  getQuarterlyKpiCards,
} from "@/lib/quarterly-report-config";
import { hasPermission } from "@/lib/rbac";
import {
  getPublicSystemSettings,
  getSystemSettingValues,
  SYSTEM_SETTING_GROUPS,
  SYSTEM_SETTINGS_PAGE_GROUPS,
} from "@/lib/system-settings";

export const metadata = {
  title: "Platform Configuration",
};

type ConfigurationTab =
  | "platform"
  | "email-templates"
  | "checklist-setup"
  | "cash-program-setup"
  | "quarterly-report-setup";

interface SystemSettingsPageProps {
  searchParams?: Promise<{ tab?: string }>;
}

const CONFIGURATION_TABS = new Set<ConfigurationTab>([
  "platform",
  "email-templates",
  "checklist-setup",
  "cash-program-setup",
  "quarterly-report-setup",
]);

function resolveConfigurationTab(tab: string | undefined): ConfigurationTab {
  return CONFIGURATION_TABS.has(tab as ConfigurationTab)
    ? (tab as ConfigurationTab)
    : "platform";
}

async function readSettingsData<T>(
  label: string,
  read: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!isDatabaseConnectionError(error)) throw error;

    logger.warn(
      `Settings page ${label} unavailable; using fallback data`,
      getDatabaseErrorLogContext(error),
    );
    return fallback;
  }
}

async function getQuarterlyReportSetupData() {
  const [
    reportQuarters,
    kpis,
    pstos,
    fourPsOptions,
    quarterlyKpiCards,
    elcacOptions,
    customReports,
  ] = await Promise.all([
    readSettingsData(
      "report quarter setup",
      () =>
        prisma.reportQuarter.findMany({
          orderBy: [{ year: "desc" }, { quarter: "desc" }],
          include: {
            _count: {
              select: {
                cestEntries: true,
                fourPsEntries: true,
                fourPsEngagements: true,
                epahpEntries: true,
              },
            },
          },
        }),
      [],
    ),
    readSettingsData(
      "CEST KPI setup",
      () =>
        prisma.qrCestKpi.findMany({
          orderBy: { sortOrder: "asc" },
          include: { _count: { select: { entries: true } } },
        }),
      [],
    ),
    readSettingsData(
      "PSTO setup",
      () =>
        prisma.psto.findMany({
          orderBy: { id: "asc" },
          include: { _count: { select: { cestEntries: true } } },
        }),
      [],
    ),
    getFourPsOptions(),
    getQuarterlyKpiCards(),
    getElcacReportOptions(),
    getCustomReportDefinitions(),
  ]);

  return {
    reportQuarters,
    kpis,
    pstos,
    fourPsOptions,
    quarterlyKpiCards,
    elcacOptions,
    customReports,
  };
}

export default async function SystemSettingsPage({
  searchParams,
}: SystemSettingsPageProps) {
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE))
    redirect("/403");

  const params = searchParams ? await searchParams : {};
  const activeTab = resolveConfigurationTab(params.tab);
  const settingKeys = new Set(
    SYSTEM_SETTINGS_PAGE_GROUPS.flatMap((group) =>
      group.settings.map((setting) => setting.key),
    ),
  );
  const emailTemplateKeys =
    SYSTEM_SETTING_GROUPS.find(
      (group) => group.id === "email_templates",
    )?.settings.map((setting) => setting.key) ?? [];

  const [
    settings,
    emailTemplateSettings,
    projectRequirementSections,
    checklistSignatoryValues,
    liquidationSignatoryValues,
    cashProgramSignatoryValues,
    quarterlyReportSetupData,
  ] = await Promise.all([
    getPublicSystemSettings([...settingKeys]),
    activeTab === "email-templates"
      ? getPublicSystemSettings(emailTemplateKeys)
      : Promise.resolve([]),
    activeTab === "checklist-setup"
      ? getProjectRequirementSections()
      : Promise.resolve([]),
    activeTab === "checklist-setup"
      ? getSystemSettingValues([...GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS])
      : Promise.resolve({}),
    activeTab === "checklist-setup"
      ? getSystemSettingValues([
          ...LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTING_KEYS,
        ])
      : Promise.resolve({}),
    activeTab === "cash-program-setup"
      ? getSystemSettingValues([CASH_PROGRAM_SIGNATORIES_SETTING_KEY])
      : Promise.resolve({} as Record<string, string>),
    activeTab === "quarterly-report-setup"
      ? getQuarterlyReportSetupData()
      : Promise.resolve(null),
  ]);
  const checklistSignatories = resolveGiaRpmoEvaluationSignatories(
    checklistSignatoryValues,
  );
  const liquidationLetterSignatory = resolveLiquidationDocumentLetterSignatory(
    liquidationSignatoryValues,
  );
  const cashProgramSignatoriesByProvince = parseCashProgramSignatoryMap(
    cashProgramSignatoryValues[CASH_PROGRAM_SIGNATORIES_SETTING_KEY],
  );

  return (
    <SystemSettingsClient
      initialGroups={SYSTEM_SETTINGS_PAGE_GROUPS.map((group) => ({
        id: group.id,
        title: group.title,
        description: group.description,
        keys: group.settings.map((setting) => setting.key),
      }))}
      initialSettings={settings.filter((setting) =>
        settingKeys.has(setting.key),
      )}
      emailTemplates={
        activeTab === "email-templates" ? (
          <EmailTemplateSettingsClient
            embedded
            initialSettings={emailTemplateSettings}
          />
        ) : undefined
      }
      quarterlyReportSetup={
        activeTab === "quarterly-report-setup" && quarterlyReportSetupData ? (
          <QuarterlyReportConfigClient
            embedded
            initialReportQuarters={JSON.parse(
              JSON.stringify(quarterlyReportSetupData.reportQuarters),
            )}
            initialKpis={JSON.parse(
              JSON.stringify(quarterlyReportSetupData.kpis),
            )}
            initialPstos={JSON.parse(
              JSON.stringify(quarterlyReportSetupData.pstos),
            )}
            initialFourPsOptions={quarterlyReportSetupData.fourPsOptions}
            initialKpiCards={quarterlyReportSetupData.quarterlyKpiCards}
            initialElcacOptions={quarterlyReportSetupData.elcacOptions}
            initialCustomReports={quarterlyReportSetupData.customReports}
          />
        ) : undefined
      }
      checklistSetup={
        activeTab === "checklist-setup" ? (
          <ChecklistTemplateSettingsClient
            embedded
            initialSections={projectRequirementSections}
            initialGiaEvaluationSignatories={checklistSignatories}
            initialLiquidationLetterSignatory={liquidationLetterSignatory}
          />
        ) : undefined
      }
      cashProgramSetup={
        activeTab === "cash-program-setup" ? (
          <CashProgramSetupClient
            initialSignatoriesByProvince={cashProgramSignatoriesByProvince}
          />
        ) : undefined
      }
    />
  );
}
