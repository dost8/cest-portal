"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageLayout, KPICard } from "@/components/layout/page-layout";
import { provinceLabels } from "@/lib/types";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  PhilippinePeso,
  Gift,
  FolderOpen,
  Ban,
} from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDistanceToNow } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { stripHtml } from "@/lib/sanitize";
import { EnhancedChart, KPIComparison } from "./enhanced-charts";
import { DashboardTabs, QuickStats } from "./dashboard-tabs";
import { DashboardError, ChartError } from "./dashboard-error";
import { DashboardFilters } from "./dashboard-filters";
import { ErrorBoundary } from "react-error-boundary";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { useTranslation } from "@/hooks/use-translation";
import { AnnouncementPanel } from "./announcement-panel";
import type { AnnouncementDeliveryConfigStatus } from "@/lib/announcement-delivery-config";

interface DashboardClientProps {
  kpis: {
    totalProjects: number;
    totalActive: number;
    totalCompleted: number;
    overdueReports: number;
    overdueLiquidations: number;
    totalFunding: number;
    cestFunding: number;
    giaFunding: number;
    otherFunding: number;
    totalCounterpartFunding: number;
    pendingDonation: number;
    unliquidatedCount: number;
  };
  provinceData: {
    province: string;
    count: number;
    dostFunding: number;
    counterpartFunding: number;
  }[];
  yearData: {
    year: number;
    count: number;
    funding: number;
    counterpart: number;
  }[];
  liquidationData: { status: string; count: number }[];
  provinceComparisonData: {
    province: string;
    count: number;
    dostFunding: number;
    counterpartFunding: number;
    beneficiaries: number;
    liquidationRate: number;
  }[];
  utilizationData: {
    year: number;
    invested: number;
    utilized: number;
    unexpended: number;
  }[];
  recentProjects: {
    id: string;
    cestCode: string;
    title: string;
    province: string;
    status: string;
    updatedAt: string;
  }[];
  announcements: {
    id: string;
    title: string;
    content: string;
    attachmentName: string | null;
    attachmentUrl: string | null;
    channels: string[];
    createdByName: string;
    createdAt: string;
  }[];
  role: string;
  entryPointsByProvince: {
    province: string;
    health: number;
    economic: number;
    drrm: number;
    environmental: number;
    hrd: number;
  }[];
  projectStatusByProvince: {
    province: string;
    unliquidatedOngoing: number;
    timeLapsed: number;
    partialLiquidation: number;
    liquidated: number;
    terminated: number;
  }[];
  donationSummaryByProvince: {
    province: string;
    forDonation: number;
    donated: number;
  }[];
  projectDurationByProvince: {
    province: string;
    ongoing: number;
    completed: number;
    terminated: number;
    total: number;
  }[];
  financialSummaryByProvince: {
    province: string;
    years: {
      year: number;
      count: number;
      dostFunding: number;
      amountLiquidated: number;
      counterpartFunding: number;
    }[];
    totals: {
      count: number;
      dostFunding: number;
      amountLiquidated: number;
      counterpartFunding: number;
    };
  }[];
  financialYears: number[];
  announcementDeliveryConfig: AnnouncementDeliveryConfigStatus | null;
}

const LIQ_COLORS: Record<string, string> = {
  "FULLY LIQUIDATED": "#22c55e",
  "PARTIALLY LIQUIDATED": "#eab308",
  "FOR LIQUIDATION": "#3b82f6",
  UNLIQUIDATED: "#ef4444",
  CLEARED: "#14b8a6",
};

const LIQ_LABELS: Record<string, string> = {
  FULLY_LIQUIDATED: "FULLY LIQUIDATED",
  PARTIALLY_LIQUIDATED: "PARTIALLY LIQUIDATED",
  FOR_LIQUIDATION: "FOR LIQUIDATION",
  UNLIQUIDATED: "UNLIQUIDATED",
  CLEARED: "CLEARED",
};

export function DashboardClient({
  kpis,
  provinceData,
  yearData,
  liquidationData,
  provinceComparisonData,
  utilizationData,
  recentProjects,
  announcements,
  role,
  entryPointsByProvince,
  projectStatusByProvince,
  financialYears,
  announcementDeliveryConfig,
}: DashboardClientProps) {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const canFilterProvince = role === "ADMIN" || role === "SUPERADMIN";

  const handleFiltersChange = (filters: {
    search?: string;
    startDate?: Date;
    endDate?: Date;
    province?: string;
    year?: number;
  }) => {
    const params = new URLSearchParams(searchParams);

    if (filters.search) params.set("search", filters.search);
    else params.delete("search");

    if (filters.startDate)
      params.set("startDate", filters.startDate.toISOString().split("T")[0]);
    else params.delete("startDate");

    if (filters.endDate)
      params.set("endDate", filters.endDate.toISOString().split("T")[0]);
    else params.delete("endDate");

    if (canFilterProvince && filters.province)
      params.set("province", filters.province);
    else params.delete("province");

    if (filters.year) params.set("year", filters.year.toString());
    else params.delete("year");

    router.push(`${pathname}?${params.toString()}`);
  };

  const dashboardExportUrl = (() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("format", "xlsx");
    return `/api/export/projects?${params.toString()}`;
  })();

  // Calculate actual liquidation rate from data
  const totalProjectsForLiq = projectStatusByProvince.reduce(
    (sum, p) =>
      sum +
      p.unliquidatedOngoing +
      p.timeLapsed +
      p.partialLiquidation +
      p.liquidated +
      p.terminated,
    0,
  );
  const totalLiquidated = projectStatusByProvince.reduce(
    (sum, p) => sum + p.liquidated,
    0,
  );
  const actualLiquidationRate =
    totalProjectsForLiq > 0
      ? Math.round((totalLiquidated / totalProjectsForLiq) * 100)
      : 0;

  // Year-over-year comparisons derived from real data
  const sortedYearData = [...yearData].sort((a, b) => b.year - a.year);
  const currentYr = sortedYearData[0] ?? null;
  const previousYr = sortedYearData[1] ?? null;
  const currentYrDost = currentYr?.funding ?? 0;
  const previousYrDost = previousYr?.funding ?? 0;
  const currentYrCounterpart = currentYr?.counterpart ?? 0;
  const previousYrCounterpart = previousYr?.counterpart ?? 0;

  const sortedUtilization = [...utilizationData].sort(
    (a, b) => b.year - a.year,
  );
  const currentYrUtil = sortedUtilization[0] ?? null;
  const previousYrUtil = sortedUtilization[1] ?? null;
  const currentUtilRate =
    currentYrUtil && currentYrUtil.invested > 0
      ? Math.round((currentYrUtil.utilized / currentYrUtil.invested) * 100)
      : actualLiquidationRate;
  const previousUtilRate =
    previousYrUtil && previousYrUtil.invested > 0
      ? Math.round((previousYrUtil.utilized / previousYrUtil.invested) * 100)
      : 0;

  const kpiCards: Array<Parameters<typeof KPICard>[0]> = [
    {
      title: t("dashboard.totalProjects"),
      value: kpis.totalProjects,
      icon: FolderOpen,
      ...KPI_COLORS.total,
    },
    {
      title: t("dashboard.activeProjects"),
      value: kpis.totalActive,
      icon: Activity,
      ...KPI_COLORS.green,
    },
    {
      title: t("dashboard.completedProjects"),
      value: kpis.totalCompleted,
      icon: CheckCircle2,
      ...KPI_COLORS.blue,
    },
    {
      title: t("dashboard.totalFunding"),
      value: formatCurrency(kpis.totalFunding),
      icon: PhilippinePeso,
      hoverContent: (
        <div className="space-y-0.5">
          <p className="pb-1 text-base font-semibold leading-none text-slate-800 dark:text-slate-100">
            DOST Funding
          </p>
          <p className="leading-6 text-[#2563eb]">
            CEST: {formatCurrency(kpis.cestFunding)}
          </p>
          <p className="leading-6 text-[#10b981]">
            GIA: {formatCurrency(kpis.giaFunding)}
          </p>
          {kpis.otherFunding > 0 && (
            <p className="leading-6 text-[#f59e0b]">
              Other: {formatCurrency(kpis.otherFunding)}
            </p>
          )}
        </div>
      ),
      ...KPI_COLORS.emerald,
    },
    {
      title: t("dashboard.totalCounterpartFunding"),
      value: formatCurrency(kpis.totalCounterpartFunding),
      icon: PhilippinePeso,
      ...KPI_COLORS.cyan,
    },
    {
      title: t("dashboard.unliquidatedProjects"),
      value: kpis.unliquidatedCount,
      icon: Ban,
      ...KPI_COLORS.orange,
    },
    {
      title: t("dashboard.overdueLiquidations"),
      value: kpis.overdueLiquidations,
      icon: AlertTriangle,
      ...KPI_COLORS.error,
    },
    {
      title: t("dashboard.overdueReports"),
      value: kpis.overdueReports,
      icon: AlertTriangle,
      ...KPI_COLORS.warning,
    },
    {
      title: t("dashboard.pendingDonations"),
      value: kpis.pendingDonation,
      icon: Gift,
      ...KPI_COLORS.purple,
    },
  ];

  const getProvinceLabel = (prov: string) => {
    if (!prov) return "Unknown";
    const normalized = prov.toUpperCase().replace(/\s+/g, "_");
    return provinceLabels[normalized] || prov;
  };

  const provinceChartData = provinceData.map((d) => ({
    name: getProvinceLabel(d.province),
    value: d.count,
    count: d.count,
    drillDownValue: d.province,
  }));

  const fundingByProvinceData = provinceData.map((d) => ({
    name: getProvinceLabel(d.province),
    dost: d.dostFunding,
    counterpart: d.counterpartFunding,
    funding: d.dostFunding,
  }));

  const statusChartData = (() => {
    const totals = projectStatusByProvince.reduce(
      (acc, item) => {
        acc.unliquidatedOngoing += item.unliquidatedOngoing;
        acc.timeLapsed += item.timeLapsed;
        acc.partialLiquidation += item.partialLiquidation;
        acc.liquidated += item.liquidated;
        acc.terminated += item.terminated;
        return acc;
      },
      {
        unliquidatedOngoing: 0,
        timeLapsed: 0,
        partialLiquidation: 0,
        liquidated: 0,
        terminated: 0,
      },
    );

    return [
      {
        name: "Unliquidated (Ongoing)",
        value: totals.unliquidatedOngoing,
        count: totals.unliquidatedOngoing,
      },
      {
        name: "Time-frame Lapsed",
        value: totals.timeLapsed,
        count: totals.timeLapsed,
      },
      {
        name: "Partial Liquidation",
        value: totals.partialLiquidation,
        count: totals.partialLiquidation,
      },
      {
        name: "Liquidated Projects",
        value: totals.liquidated,
        count: totals.liquidated,
      },
      {
        name: "Terminated Projects",
        value: totals.terminated,
        count: totals.terminated,
      },
    ].filter((item) => item.value > 0);
  })();

  const yearChartData = yearData.map((d) => ({
    name: d.year.toString(),
    value: d.count,
    count: d.count,
    funding: d.funding,
    counterpart: d.counterpart,
    year: d.year,
  }));

  const entryPointsByProvinceChartData = entryPointsByProvince
    .filter((p) => p.health + p.economic + p.drrm + p.environmental + p.hrd > 0)
    .map((p) => ({
      name: getProvinceLabel(p.province),
      health: p.health,
      economic: p.economic,
      drrm: p.drrm,
      environmental: p.environmental,
      hrd: p.hrd,
    }));

  const liquidationChartData = liquidationData.map((d) => ({
    name:
      LIQ_LABELS[d.status] ??
      d.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    value: d.count,
    count: d.count,
    status: d.status,
  }));

  const utilizationChartData = utilizationData.map((d) => ({
    name: d.year.toString(),
    invested: d.invested,
    utilized: d.utilized,
    unexpended: d.unexpended,
    year: d.year,
  }));

  return (
    <ErrorBoundary FallbackComponent={DashboardError}>
      <PageLayout
        className="animate-in fade-in duration-700"
        header={{
          title: t("nav.dashboard"),
          description: t("dashboard.summaryDesc"),
          actions: (
            <div className="flex gap-2 flex-wrap">
              {can(Permissions.PROJECT_GEO_VIEW) &&
                can(Permissions.PROJECT_EDIT) && (
                  <Button variant="outline" asChild size="sm" className="h-9">
                    <Link href="/map">{t("dashboard.updateGeoTags")}</Link>
                  </Button>
                )}

              {(can(Permissions.REPORT_VIEW) ||
                can(Permissions.PROJECT_VIEW)) && (
                <Button variant="outline" asChild size="sm" className="h-9">
                  <a href={dashboardExportUrl} download>
                    {t("common.export")}
                  </a>
                </Button>
              )}

              {can(Permissions.PROJECT_VIEW) && (
                <Button variant="outline" asChild size="sm" className="h-9">
                  <Link href="/announcements">{t("nav.announcements")}</Link>
                </Button>
              )}

              {can(Permissions.PROJECT_VIEW) && (
                <Button variant="outline" asChild size="sm" className="h-9">
                  <Link href="/map">{t("nav.map")}</Link>
                </Button>
              )}

              {can(Permissions.PROJECT_CREATE) && (
                <Button asChild size="sm" className="h-9">
                  <Link href="/projects/new">+ {t("projects.addProject")}</Link>
                </Button>
              )}
            </div>
          ),
        }}
      >
        <div className="space-y-6">
          {announcements.length > 0 && (
            <AnnouncementPanel
              announcements={announcements}
              canManage={can(Permissions.SETTINGS_MANAGE)}
              mode="banner"
              sticky={false}
              deliveryConfig={announcementDeliveryConfig}
            />
          )}

          <div className="grid auto-rows-fr grid-cols-1 gap-3 min-[560px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {kpiCards.map((kpi, index) => (
              <KPICard
                key={index}
                title={kpi.title}
                value={kpi.value}
                icon={kpi.icon}
                color={kpi.color}
                bg={kpi.bg}
                hoverContent={kpi.hoverContent}
              />
            ))}
          </div>

          <DashboardFilters
            key={searchParams.toString()}
            onFiltersChange={handleFiltersChange}
            availableProvinces={Object.keys(provinceLabels)}
            availableYears={
              financialYears.length > 0
                ? financialYears
                : [new Date().getFullYear()]
            }
            provinceLabels={provinceLabels as Record<string, string>}
            allowProvinceFilter={canFilterProvince}
          />
          {/* Tabbed Dashboard */}
          <DashboardTabs
            overviewTab={
              <div className="space-y-4">
                <QuickStats
                  title={t("dashboard.quickStats")}
                  stats={[
                    {
                      label: t("dashboard.totalProjects"),
                      value: kpis.totalProjects,
                    },
                    {
                      label: t("dashboard.activeProjects"),
                      value: kpis.totalActive,
                    },
                    {
                      label: t("dashboard.completedProjects"),
                      value: kpis.totalCompleted,
                    },
                    {
                      label: t("dashboard.liquidationRate"),
                      value: `${actualLiquidationRate}%`,
                    },
                  ]}
                />

                <div className="grid gap-4 lg:grid-cols-2">
                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.byProvince")}
                      data={provinceChartData}
                      type="bar"
                      drillDownPath="/projects"
                      showTrend
                    />
                  </ErrorBoundary>

                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.byStatus")}
                      data={statusChartData}
                      type="pie"
                      colors={{
                        "Unliquidated (Ongoing)": "#4f86f7",
                        "Time-frame Lapsed": "#f44336",
                        "Partial Liquidation": "#ffc107",
                        "Liquidated Projects": "#35b24a",
                        "Terminated Projects": "#9c27ff",
                      }}
                      height={350}
                    />
                  </ErrorBoundary>

                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.projectsByYear")}
                      data={yearChartData}
                      type="line"
                    />
                  </ErrorBoundary>

                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.cestEntryPoints")}
                      data={entryPointsByProvinceChartData}
                      type="bar"
                      height={340}
                      horizontal
                      stackedSeries={[
                        {
                          dataKey: "health",
                          name: "Health & Nutrition",
                          color: "#ff1f1f",
                        },
                        {
                          dataKey: "economic",
                          name: "Economic Development",
                          color: "#3b82f6",
                        },
                        { dataKey: "drrm", name: "DRRM/CCA", color: "#f59e0b" },
                        {
                          dataKey: "environmental",
                          name: "Environmental Protection",
                          color: "#22c55e",
                        },
                        {
                          dataKey: "hrd",
                          name: "Human Resource Development",
                          color: "#a855f7",
                        },
                      ]}
                    />
                  </ErrorBoundary>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">
                      {t("dashboard.recentActivity")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[300px]">
                      <div className="grid gap-3 md:grid-cols-2">
                        {recentProjects.length === 0 && (
                          <div className="col-span-2">
                            <EmptyState
                              title={t("activity.noActivity")}
                              description={t("projects.noProjects")}
                            />
                          </div>
                        )}
                        {recentProjects.map((project) => (
                          <Link
                            key={project.id}
                            href={`/projects/${project.id}`}
                            className="flex min-w-0 max-w-full items-center justify-between gap-2 overflow-hidden rounded-md border p-3 transition-colors hover:bg-accent"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium truncate">
                                {project.cestCode} - {stripHtml(project.title)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {getProvinceLabel(project.province)} &middot;{" "}
                                {formatDistanceToNow(
                                  new Date(project.updatedAt),
                                  {
                                    addSuffix: true,
                                  },
                                )}
                              </p>
                            </div>
                            <Badge
                              variant={
                                project.status === "ONGOING"
                                  ? "default"
                                  : project.status === "COMPLETED" ||
                                      project.status === "CLEARED"
                                    ? "secondary"
                                    : project.status === "TERMINATED"
                                      ? "destructive"
                                      : "outline"
                              }
                              className="ml-2 shrink-0"
                            >
                              {project.status}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>
            }
            financialTab={
              <div className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.dostVsUtilized")}
                      data={utilizationChartData}
                      type="area"
                    />
                  </ErrorBoundary>

                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.fundingByProvince")}
                      data={fundingByProvinceData}
                      type="bar"
                      height={350}
                    />
                  </ErrorBoundary>
                </div>

                {/* KPI Comparisons */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <KPIComparison
                    title={`DOST Funding (${currentYr?.year ?? "Current Year"} vs ${previousYr?.year ?? "Prev Year"})`}
                    current={currentYrDost}
                    previous={previousYrDost}
                    format="currency"
                  />
                  <KPIComparison
                    title={`Counterpart Funding (${currentYr?.year ?? "Current Year"} vs ${previousYr?.year ?? "Prev Year"})`}
                    current={currentYrCounterpart}
                    previous={previousYrCounterpart}
                    format="currency"
                  />
                  <KPIComparison
                    title={`${t("dashboard.utilizationRate")} (${currentYrUtil?.year ?? "Current Year"} vs ${previousYrUtil?.year ?? "Prev Year"})`}
                    current={currentUtilRate}
                    previous={previousUtilRate}
                    format="number"
                  />
                </div>
              </div>
            }
            operationalTab={
              <div className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.liquidationStatusDist")}
                      data={liquidationChartData}
                      type="pie"
                      colors={LIQ_COLORS}
                    />
                  </ErrorBoundary>

                  <ErrorBoundary FallbackComponent={ChartError}>
                    <EnhancedChart
                      title={t("dashboard.projectStatusByLiq")}
                      data={projectStatusByProvince
                        .filter(
                          (p) =>
                            p.unliquidatedOngoing +
                              p.timeLapsed +
                              p.partialLiquidation +
                              p.liquidated +
                              p.terminated >
                            0,
                        )
                        .map((p) => ({
                          name: getProvinceLabel(p.province),
                          unliquidatedOngoing: p.unliquidatedOngoing,
                          timeLapsed: p.timeLapsed,
                          partialLiquidation: p.partialLiquidation,
                          liquidated: p.liquidated,
                          terminated: p.terminated,
                        }))}
                      type="bar"
                      height={340}
                      horizontal
                      stackedSeries={[
                        {
                          dataKey: "unliquidatedOngoing",
                          name: "Ongoing",
                          color: "#3b82f6",
                        },
                        {
                          dataKey: "timeLapsed",
                          name: "Time Lapsed",
                          color: "#ef4444",
                        },
                        {
                          dataKey: "partialLiquidation",
                          name: "Partial Liquidation",
                          color: "#f59e0b",
                        },
                        {
                          dataKey: "liquidated",
                          name: "Liquidated",
                          color: "#22c55e",
                        },
                        {
                          dataKey: "terminated",
                          name: "Terminated",
                          color: "#6b7280",
                        },
                      ]}
                    />
                  </ErrorBoundary>
                </div>

                {/* Enhanced Operational Metrics */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {t("dashboard.overdueItems")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                        {kpis.overdueReports + kpis.overdueLiquidations}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="destructive">
                          {t("dashboard.critical")}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {t("dashboard.reportsAndLiq", {
                            reports: kpis.overdueReports,
                            liquidations: kpis.overdueLiquidations,
                          })}
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {t("dashboard.pendingDonations")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                        {kpis.pendingDonation}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="secondary">
                          {t("dashboard.actionNeeded")}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {t("dashboard.awaitingDonation")}
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {t("liquidation.unliquidated")} Projects
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">
                        {kpis.unliquidatedCount}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="outline">
                          {t("dashboard.monitor")}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {t("dashboard.requireAttention")}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Liquidation Performance by Province */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">
                      {t("dashboard.liqPerformance")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-md border overflow-x-auto">
                      <table className="w-max min-w-full table-auto text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b bg-muted/50">
                            <th className="break-words p-2 text-left font-medium sm:p-3">
                              {t("projects.province")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.ongoing")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.timeLapsed")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.partial")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.liquidated")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.terminated")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.liquidationRate")}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {kpis.totalProjects === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-0 border-0">
                                <EmptyState />
                              </td>
                            </tr>
                          ) : (
                            projectStatusByProvince.map((p) => {
                              const total =
                                p.unliquidatedOngoing +
                                p.timeLapsed +
                                p.partialLiquidation +
                                p.liquidated +
                                p.terminated;
                              if (total === 0) return null;

                              const liquidationRate =
                                total > 0
                                  ? Math.round((p.liquidated / total) * 100)
                                  : 0;

                              return (
                                <tr
                                  key={p.province}
                                  className="border-b last:border-0 hover:bg-muted/50 transition-colors"
                                >
                                  <td className="break-words p-2 font-medium sm:p-3">
                                    {getProvinceLabel(p.province)}
                                  </td>
                                  <td className="break-words p-2 text-right sm:p-3">
                                    {p.unliquidatedOngoing}
                                  </td>
                                  <td className="break-words p-2 text-right text-red-600 sm:p-3">
                                    {p.timeLapsed}
                                  </td>
                                  <td className="break-words p-2 text-right text-yellow-600 sm:p-3">
                                    {p.partialLiquidation}
                                  </td>
                                  <td className="break-words p-2 text-right text-green-600 sm:p-3">
                                    {p.liquidated}
                                  </td>
                                  <td className="break-words p-2 text-right text-gray-600 sm:p-3">
                                    {p.terminated}
                                  </td>
                                  <td className="break-words p-2 text-right sm:p-3">
                                    <span
                                      className={
                                        liquidationRate >= 80
                                          ? "text-green-600 font-semibold"
                                          : liquidationRate >= 50
                                            ? "text-yellow-600 font-semibold"
                                            : "text-red-600 font-semibold"
                                      }
                                    >
                                      {liquidationRate}%
                                    </span>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            }
            geographicalTab={
              <div className="space-y-4">
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-lg">
                      {t("dashboard.provinceComparison")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-md border overflow-x-auto">
                      <table className="w-max min-w-full table-auto text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b bg-muted/50">
                            <th className="break-words p-2 text-left font-medium sm:p-3">
                              {t("projects.province")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("nav.projects")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.totalFunding")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("budget.fields.counterpart")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.beneficiaries")}
                            </th>
                            <th className="break-words p-2 text-right font-medium sm:p-3">
                              {t("dashboard.liquidationRate")}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {kpis.totalProjects === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-0 border-0">
                                <EmptyState />
                              </td>
                            </tr>
                          ) : (
                            provinceComparisonData.map((p) => (
                              <tr
                                key={p.province}
                                className="border-b last:border-0"
                              >
                                <td className="break-words p-2 font-medium sm:p-3">
                                  {getProvinceLabel(p.province)}
                                </td>
                                <td className="break-words p-2 text-right sm:p-3">
                                  {p.count}
                                </td>
                                <td className="break-words p-2 text-right sm:p-3">
                                  {formatCurrency(p.dostFunding)}
                                </td>
                                <td className="break-words p-2 text-right sm:p-3">
                                  {formatCurrency(p.counterpartFunding)}
                                </td>
                                <td className="break-words p-2 text-right sm:p-3">
                                  {p.beneficiaries.toLocaleString()}
                                </td>
                                <td className="break-words p-2 text-right sm:p-3">
                                  <span
                                    className={
                                      p.liquidationRate >= 80
                                        ? "text-green-600 font-semibold"
                                        : p.liquidationRate >= 50
                                          ? "text-yellow-600 font-semibold"
                                          : "text-red-600 font-semibold"
                                    }
                                  >
                                    {p.liquidationRate}%
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </div>
            }
          />
        </div>
      </PageLayout>
    </ErrorBoundary>
  );
}
