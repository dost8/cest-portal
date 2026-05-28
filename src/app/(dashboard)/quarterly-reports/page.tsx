import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { CestEntryClient } from "@/components/quarterly-reports/cest-entry-client";
import { CustomReportEntryClient } from "@/components/quarterly-reports/custom-report-entry-client";
import { FourPsEntryClient } from "@/components/quarterly-reports/four-ps-entry-client";
import { EpahpEntryClient } from "@/components/quarterly-reports/epahp-entry-client";
import { ElcacEntryClient } from "@/components/quarterly-reports/elcac-entry-client";
import { QuarterlyReportsShell } from "@/components/quarterly-reports/quarterly-reports-shell";
import { QuarterlyReportsTabs } from "@/components/quarterly-reports/quarterly-reports-tabs";
import { getCestEntryBootstrapData } from "@/lib/quarterly-report-bootstrap";
import {
  getCustomReportDefinitions,
  getElcacReportOptions,
  getFourPsOptions,
  getQuarterlyKpiCards,
} from "@/lib/quarterly-report-config";
import { buildReportQuarterOptions } from "@/lib/report-quarters";
import { getElcacYearOptions } from "@/lib/elcac-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Quarterly Reports",
};

type QuarterlyReportTab =
  | "cest"
  | "four-ps"
  | "epahp"
  | "elcac"
  | `custom:${string}`;

interface QuarterlyReportsPageProps {
  searchParams?: Promise<{ tab?: string }>;
}

export default async function QuarterlyReportsPage({
  searchParams,
}: QuarterlyReportsPageProps) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!hasPermission(session.user as any, Permissions.REPORT_VIEW))
    redirect("/403");

  const params = searchParams ? await searchParams : {};

  const canManage = hasPermission(
    session.user as any,
    Permissions.REPORT_MANAGE,
  );
  const [
    { quarters: cestQuarters, kpis, pstos },
    reportQuarters,
    yearOptions,
    fourPsOptions,
    quarterlyKpiCards,
    elcacOptions,
    customReports,
  ] = await Promise.all([
    getCestEntryBootstrapData(),
    buildReportQuarterOptions(),
    getElcacYearOptions(),
    getFourPsOptions(),
    getQuarterlyKpiCards(),
    getElcacReportOptions(),
    getCustomReportDefinitions(),
  ]);
  const customTabValues = new Set(
    customReports.map((report) => `custom:${report.id}`),
  );
  const baseTabValues = new Set(["cest", "four-ps", "epahp", "elcac"]);
  const requestedTab = params.tab ?? "";
  const initialTab =
    baseTabValues.has(requestedTab) || customTabValues.has(requestedTab)
      ? (requestedTab as QuarterlyReportTab)
      : "cest";

  return (
    <QuarterlyReportsShell>
      <QuarterlyReportsTabs
        initialTab={initialTab}
        cest={
          <CestEntryClient
            quarters={cestQuarters}
            kpis={kpis}
            pstos={pstos}
            kpiCardsConfig={quarterlyKpiCards.cest}
            canManage={canManage}
          />
        }
        fourPs={
          <FourPsEntryClient
            quarters={JSON.parse(JSON.stringify(reportQuarters))}
            options={fourPsOptions}
            kpiCardsConfig={quarterlyKpiCards.fourPs}
            canManage={canManage}
          />
        }
        epahp={
          <EpahpEntryClient
            quarters={JSON.parse(JSON.stringify(reportQuarters))}
            kpiCardsConfig={quarterlyKpiCards.epahp}
          />
        }
        elcac={
          <ElcacEntryClient
            yearOptions={yearOptions}
            kpiCardsConfig={quarterlyKpiCards.elcac}
            reportOptions={elcacOptions}
          />
        }
        customReports={customReports.map((report) => ({
          id: report.id,
          label: report.name,
          content: (
            <CustomReportEntryClient
              definition={report}
              quarters={JSON.parse(JSON.stringify(reportQuarters))}
              canManage={canManage}
            />
          ),
        }))}
      />
    </QuarterlyReportsShell>
  );
}
