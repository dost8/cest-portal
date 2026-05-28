"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Award,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  PhilippinePeso,
  Target,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import {
  DataTableFilters,
  FilterField,
} from "@/components/layout/data-table-layout";
import { PageLayout } from "@/components/layout/page-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableEmptyState } from "@/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Permissions } from "@/config/permissions";
import { usePermissions } from "@/hooks/use-permissions";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { provinceLabels } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { chartTextColorClass } from "@/lib/csp-style-classes";

interface ReportsClientProps {
  provinceData: {
    province: string;
    count: number;
    fundedProjects: number;
    ongoingProjects: number;
    dostFunding: number;
    counterpartFunding: number;
    totalFunding: number;
    amountLiquidated: number;
    unliquidatedBalance: number;
    beneficiaries: number;
    utilizationRate: number;
    liquidationRate: number;
    pendingLiquidations: number;
    overdueSemestralReports: number;
    overdueLiquidations: number;
    projectsWithoutLiquidationDueDate: number;
    complianceRate: number;
  }[];
  yearData: {
    year: number;
    count: number;
    funding: number;
    liquidated: number;
    unliquidatedBalance: number;
    beneficiaries: number;
  }[];
  beneficiaryData: {
    communities: number;
    groups: number;
    individuals: number;
    fourPs: number;
  };
  impactSummary: {
    technologyProjects: number;
    technologiesDeployed: number;
    averageIncomeChange: number | null;
    incomeRecords: number;
    averageProductionChange: number | null;
    productionRecords: number;
    averageEmploymentChange: number | null;
    employmentRecords: number;
    gidaProjects: number;
    conflictAreaProjects: number;
    marginalizedProjects: number;
  };
  componentAnalytics: {
    key: string;
    label: string;
    projectFilter: string;
    projectCount: number;
    communities: number;
    groups: number;
    beneficiaries: number;
    fourPs: number;
    dostFunding: number;
    totalFunding: number;
    provinceBreakdown: Record<
      string,
      {
        projectCount: number;
        communities: number;
        groups: number;
        beneficiaries: number;
        fourPs: number;
        dostFunding: number;
        totalFunding: number;
      }
    >;
  }[];
  beneficiaryAnalytics: {
    key: string;
    label: string;
    projectFilter: string;
    projectCount: number;
    beneficiaries: number;
    dostFunding: number;
    provinceBreakdown: Record<
      string,
      {
        projectCount: number;
        beneficiaries: number;
        dostFunding: number;
      }
    >;
  }[];
  baseline: {
    generatedAt: string;
    provinceScope: string;
    projectUniverse: string;
    accountingBaseline: string;
    utilizationFormula: string;
    complianceRule: string;
    impactBaseline: string;
  };
}

const formatYAxis = (value: number) => {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toString();
};

const formatMetricValue = (
  value: number | string,
  kind?: "currency" | "percent",
) => {
  if (typeof value === "string") return value;
  if (kind === "currency") return formatCurrency(value);
  if (kind === "percent") return `${value}%`;
  return value.toLocaleString();
};

const percentOrRecords = (value: number | null, records: number) =>
  value === null ? `${records.toLocaleString()} records` : `${value}%`;

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-md border bg-background p-3 text-sm shadow-lg">
      <p className="font-medium">{label}</p>
      {payload.map((entry: any, index: number) => (
        <p key={index} className={chartTextColorClass(entry.color)}>
          {entry.name}:{" "}
          {typeof entry.value === "number" &&
          /funding|liquidated|balance/i.test(entry.name)
            ? formatCurrency(entry.value)
            : typeof entry.value === "number"
              ? entry.value.toLocaleString()
              : entry.value}
        </p>
      ))}
    </div>
  );
};

function MetricTile({
  label,
  value,
  kind,
  tone = "default",
}: {
  label: string;
  value: number | string;
  kind?: "currency" | "percent";
  tone?: "default" | "danger" | "success";
}) {
  const toneClass =
    tone === "danger"
      ? "text-red-600 dark:text-red-400"
      : tone === "success"
        ? "text-green-600 dark:text-green-400"
        : "text-foreground";

  return (
    <div className="rounded-md border bg-background p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${toneClass}`}>
        {formatMetricValue(value, kind)}
      </p>
    </div>
  );
}

function SectionHeader({
  title,
  description,
  badge,
}: {
  title: string;
  description?: string;
  badge?: string;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <CardTitle className="text-lg">{title}</CardTitle>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {badge && <Badge variant="outline">{badge}</Badge>}
    </div>
  );
}

export function EnhancedReportsClient({
  provinceData,
  yearData,
  beneficiaryData,
  impactSummary,
  componentAnalytics,
  beneficiaryAnalytics,
  baseline,
}: ReportsClientProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { toast } = useToast();
  const { can } = usePermissions();
  const [search, setSearch] = useState("");
  const [selectedProvince, setSelectedProvince] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);

  const filteredProvinceData = useMemo(() => {
    return provinceData.filter((province) => {
      const label = provinceLabels[province.province] || province.province;
      const matchesSearch = search
        ? label.toLowerCase().includes(search.toLowerCase())
        : true;
      const matchesProvince =
        selectedProvince === "all" || province.province === selectedProvince;
      return matchesSearch && matchesProvince;
    });
  }, [provinceData, search, selectedProvince]);

  const activeProvinceFilters = useMemo(
    () => filteredProvinceData.map((item) => item.province),
    [filteredProvinceData],
  );

  const filteredTotals = useMemo(() => {
    const dostFunding = filteredProvinceData.reduce(
      (sum, item) => sum + item.dostFunding,
      0,
    );
    const counterpartFunding = filteredProvinceData.reduce(
      (sum, item) => sum + item.counterpartFunding,
      0,
    );
    const amountLiquidated = filteredProvinceData.reduce(
      (sum, item) => sum + item.amountLiquidated,
      0,
    );
    const overdueLiquidations = filteredProvinceData.reduce(
      (sum, item) => sum + item.overdueLiquidations,
      0,
    );
    return {
      projects: filteredProvinceData.reduce((sum, item) => sum + item.count, 0),
      fundedProjects: filteredProvinceData.reduce(
        (sum, item) => sum + item.fundedProjects,
        0,
      ),
      dostFunding,
      counterpartFunding,
      totalProjectFunding: filteredProvinceData.reduce(
        (sum, item) => sum + item.totalFunding,
        0,
      ),
      amountLiquidated,
      unliquidatedBalance: filteredProvinceData.reduce(
        (sum, item) => sum + item.unliquidatedBalance,
        0,
      ),
      beneficiaries: filteredProvinceData.reduce(
        (sum, item) => sum + item.beneficiaries,
        0,
      ),
      overdueLiquidations,
      pendingLiquidations: filteredProvinceData.reduce(
        (sum, item) => sum + item.pendingLiquidations,
        0,
      ),
      projectsWithoutLiquidationDueDate: filteredProvinceData.reduce(
        (sum, item) => sum + item.projectsWithoutLiquidationDueDate,
        0,
      ),
      liquidationRate:
        dostFunding > 0
          ? Math.round((amountLiquidated / dostFunding) * 100)
          : 0,
    };
  }, [filteredProvinceData]);

  const provinceChartData = useMemo(
    () =>
      filteredProvinceData.map((province) => ({
        name: provinceLabels[province.province] || province.province,
        projects: province.count,
        funding: province.dostFunding,
        liquidated: province.amountLiquidated,
        unliquidated: province.unliquidatedBalance,
      })),
    [filteredProvinceData],
  );

  const scopedComponentAnalytics = useMemo(() => {
    if (activeProvinceFilters.length === provinceData.length) {
      return componentAnalytics.filter(
        (component) =>
          component.projectCount > 0 ||
          component.beneficiaries > 0 ||
          component.dostFunding > 0,
      );
    }

    return componentAnalytics
      .map((component) => {
        const totals = activeProvinceFilters.reduce(
          (sum, province) => {
            const item = component.provinceBreakdown[province];
            if (!item) return sum;

            return {
              projectCount: sum.projectCount + item.projectCount,
              communities: sum.communities + item.communities,
              groups: sum.groups + item.groups,
              beneficiaries: sum.beneficiaries + item.beneficiaries,
              fourPs: sum.fourPs + item.fourPs,
              dostFunding: sum.dostFunding + item.dostFunding,
              totalFunding: sum.totalFunding + item.totalFunding,
            };
          },
          {
            projectCount: 0,
            communities: 0,
            groups: 0,
            beneficiaries: 0,
            fourPs: 0,
            dostFunding: 0,
            totalFunding: 0,
          },
        );

        return { ...component, ...totals };
      })
      .filter(
        (component) =>
          component.projectCount > 0 ||
          component.beneficiaries > 0 ||
          component.dostFunding > 0,
      );
  }, [activeProvinceFilters, componentAnalytics, provinceData.length]);

  const scopedBeneficiaryAnalytics = useMemo(() => {
    if (activeProvinceFilters.length === provinceData.length) {
      return beneficiaryAnalytics.filter(
        (beneficiary) =>
          beneficiary.projectCount > 0 ||
          beneficiary.beneficiaries > 0 ||
          beneficiary.dostFunding > 0,
      );
    }

    return beneficiaryAnalytics
      .map((beneficiary) => {
        const totals = activeProvinceFilters.reduce(
          (sum, province) => {
            const item = beneficiary.provinceBreakdown[province];
            if (!item) return sum;

            return {
              projectCount: sum.projectCount + item.projectCount,
              beneficiaries: sum.beneficiaries + item.beneficiaries,
              dostFunding: sum.dostFunding + item.dostFunding,
            };
          },
          {
            projectCount: 0,
            beneficiaries: 0,
            dostFunding: 0,
          },
        );

        return { ...beneficiary, ...totals };
      })
      .filter(
        (beneficiary) =>
          beneficiary.projectCount > 0 ||
          beneficiary.beneficiaries > 0 ||
          beneficiary.dostFunding > 0,
      );
  }, [activeProvinceFilters, beneficiaryAnalytics, provinceData.length]);

  const selectedProvinceLabel =
    selectedProvince === "all"
      ? t("reports.allVisibleProvinces")
      : provinceLabels[selectedProvince] || selectedProvince;

  const projectListHref = useCallback(
    (params: Record<string, string>) => {
      const query = new URLSearchParams(params);
      if (selectedProvince !== "all" && !query.has("province")) {
        query.set("province", selectedProvince);
      }
      return `/projects?${query.toString()}`;
    },
    [selectedProvince],
  );

  const buildExportUrl = useCallback(
    (baseUrl: string) => {
      const [path, queryString] = baseUrl.split("?");
      const params = new URLSearchParams(queryString ?? "");
      const allProvinces = Array.from(
        new Set(provinceData.map((item) => item.province)),
      );

      if (
        activeProvinceFilters.length > 0 &&
        activeProvinceFilters.length < allProvinces.length
      ) {
        params.set("provinces", activeProvinceFilters.join(","));
      }

      const nextQuery = params.toString();
      return nextQuery ? `${path}?${nextQuery}` : path;
    },
    [activeProvinceFilters, provinceData],
  );

  const yearTrends = useMemo(() => {
    if (yearData.length < 2)
      return {
        projects: undefined as number | undefined,
        funding: undefined as number | undefined,
      };
    const sorted = [...yearData].sort((a, b) => a.year - b.year);
    const current = sorted[sorted.length - 1];
    const previous = sorted[sorted.length - 2];
    return {
      projects:
        previous.count > 0
          ? +(
              ((current.count - previous.count) / previous.count) *
              100
            ).toFixed(1)
          : undefined,
      funding:
        previous.funding > 0
          ? +(
              ((current.funding - previous.funding) / previous.funding) *
              100
            ).toFixed(1)
          : undefined,
    };
  }, [yearData]);

  const kpiData = [
    {
      title: t("reports.projects"),
      value: filteredTotals.projects,
      icon: FolderOpen,
      ...KPI_COLORS.slate,
      ...(yearTrends.projects !== undefined
        ? {
            trend: {
              value: yearTrends.projects,
              label: t("reports.vsLastYear"),
            },
          }
        : {}),
    },
    {
      title: t("reports.dostFunding"),
      value: formatCurrency(filteredTotals.dostFunding),
      icon: PhilippinePeso,
      ...KPI_COLORS.emerald,
      ...(yearTrends.funding !== undefined
        ? {
            trend: {
              value: yearTrends.funding,
              label: t("reports.vsLastYear"),
            },
          }
        : {}),
    },
    {
      title: t("reports.liquidated"),
      value: formatCurrency(filteredTotals.amountLiquidated),
      icon: PhilippinePeso,
      ...KPI_COLORS.blue,
    },
    {
      title: t("reports.unliquidated"),
      value: formatCurrency(filteredTotals.unliquidatedBalance),
      icon: Target,
      ...KPI_COLORS.purple,
    },
  ];

  const exportOptions = useMemo(
    () => [
      {
        id: "province-xlsx",
        url: "/api/export/projects?format=xlsx",
        label: t("reports.export.provinceSummary"),
        icon: FileSpreadsheet,
        ext: "xlsx",
        permission: Permissions.REPORT_VIEW,
      },
      {
        id: "province-csv",
        url: "/api/export/projects?format=csv",
        label: t("reports.export.allProvinceCsv"),
        icon: Download,
        ext: "csv",
        permission: Permissions.REPORT_VIEW,
      },
      {
        id: "province-pdf",
        url: "/api/export/projects/pdf",
        label: t("reports.export.allProvincePdf"),
        icon: FileText,
        ext: "pdf",
        permission: Permissions.REPORT_VIEW,
      },
      {
        id: "liquidation",
        url: "/api/export/liquidation",
        label: t("reports.export.liquidationStatus"),
        icon: FileSpreadsheet,
        ext: "xlsx",
        permission: Permissions.PROJECT_LIQUIDATION_VIEW,
      },
      {
        id: "beneficiaries",
        url: "/api/export/beneficiaries",
        label: t("reports.beneficiaries"),
        icon: FileSpreadsheet,
        ext: "xlsx",
        permission: Permissions.PROJECT_BENEFICIARIES_VIEW,
      },
      {
        id: "cest-summary",
        url: "/api/export/cest-summary",
        label: t("reports.export.cestSummary"),
        icon: FileSpreadsheet,
        ext: "xlsx",
        permission: Permissions.REPORT_VIEW,
      },
      {
        id: "impact",
        url: "/api/export/impact-assessment",
        label: t("reports.export.impactAssessment"),
        icon: Award,
        ext: "xlsx",
        permission: Permissions.REPORT_VIEW,
      },
      {
        id: "budget",
        url: "/api/export/budget-utilization",
        label: t("reports.export.budgetUtilization"),
        icon: Activity,
        ext: "xlsx",
        permission: Permissions.BUDGET_VIEW,
      },
    ],
    [t],
  );

  const visibleExportOptions = useMemo(
    () => exportOptions.filter((option) => can(option.permission)),
    [can, exportOptions],
  );

  const handleExport = useCallback(
    async (id: string, url: string, filename: string) => {
      setExportingId(id);
      try {
        const response = await fetch(buildExportUrl(url));
        if (!response.ok) {
          const message =
            response.status === 401
              ? t("quarterly.sessionExpired")
              : response.status === 403
                ? t("reports.export.permissionDenied")
                : t("reports.export.failedTryAgain");
          throw new Error(message);
        }
        const blob = await response.blob();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        URL.revokeObjectURL(link.href);
        toast({
          title: t("reports.export.started"),
          description: t("reports.export.startedDescription"),
        });
      } catch (error) {
        toast({
          title: t("reports.export.failed"),
          description:
            error instanceof Error
              ? error.message
              : t("reports.export.failedTryAgain"),
          variant: "destructive",
        });
      } finally {
        setExportingId(null);
      }
    },
    [buildExportUrl, t, toast],
  );

  const handleImport = useCallback(
    async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/projects/import", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(payload.error || t("quarterly.toast.importFailed"));

      toast({
        title: t("quarterly.toast.importCompleted"),
        description: t("reports.importCompleted", {
          count: payload.imported,
          errors: payload.errors?.length || 0,
        }),
      });
      router.refresh();
    },
    [router, t, toast],
  );

  return (
    <PageLayout
      header={{
        title: t("nav.reports"),
        description: t("reports.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() =>
                handleExport(
                  "all",
                  "/api/export/projects?format=xlsx",
                  "all-projects.xlsx",
                )
              }
              disabled={
                exportingId === "all" || filteredProvinceData.length === 0
              }
            >
              {exportingId === "all" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="mr-2 h-4 w-4" />
              )}
              {t("quarterly.exportExcel")}
            </Button>
            {can(Permissions.PROJECT_CREATE) && (
              <SpreadsheetImportDialog
                buttonLabel={t("common.import")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("reports.importTitle")}
                description={t("reports.importDescription")}
                importLabel={t("reports.importProjects")}
                onImport={handleImport}
                templateUrl="/import-templates/projects.csv"
              />
            )}
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 lg:grid-cols-4"
      kpiCards={kpiData}
    >
      <DataTableFilters
        search={search}
        onSearchChange={setSearch}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters((value) => !value)}
        hasActiveFilters={
          search.trim().length > 0 || selectedProvince !== "all"
        }
        onClearFilters={() => {
          setSearch("");
          setSelectedProvince("all");
        }}
        searchPlaceholder={t("reports.searchProvince")}
        filterContent={
          <FilterField label={t("projects.province")}>
            <Select
              value={selectedProvince}
              onValueChange={setSelectedProvince}
            >
              <SelectTrigger>
                <SelectValue placeholder={t("projects.province")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("dashboard.filters.allProvinces")}
                </SelectItem>
                {Object.entries(provinceLabels)
                  .filter(([key]) =>
                    provinceData.some((item) => item.province === key),
                  )
                  .map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FilterField>
        }
      />

      <Tabs defaultValue="accounting" className="min-w-0 space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1">
          <TabsTrigger value="accounting" className="h-9 text-xs sm:text-sm">
            {t("reports.accounting")}
          </TabsTrigger>
          <TabsTrigger value="impact" className="h-9 text-xs sm:text-sm">
            {t("reports.stImpact")}
          </TabsTrigger>
          <TabsTrigger value="exports" className="h-9 text-xs sm:text-sm">
            {t("reports.trendsExports")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="accounting" className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <SectionHeader title={t("reports.accountingSnapshot")} />
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricTile
                  label={t("reports.fundedProjects")}
                  value={filteredTotals.fundedProjects}
                />
                <MetricTile
                  label={t("reports.totalProjectFunding")}
                  value={filteredTotals.totalProjectFunding}
                  kind="currency"
                />
                <MetricTile
                  label={t("reports.counterpartFunding")}
                  value={filteredTotals.counterpartFunding}
                  kind="currency"
                />
                <MetricTile
                  label={t("reports.beneficiaries")}
                  value={filteredTotals.beneficiaries}
                />
                <MetricTile
                  label={t("reports.liquidationRate")}
                  value={filteredTotals.liquidationRate}
                  kind="percent"
                />
                <MetricTile
                  label={t("reports.pendingLiquidations")}
                  value={filteredTotals.pendingLiquidations}
                />
                <MetricTile
                  label={t("reports.overdueLiquidations")}
                  value={filteredTotals.overdueLiquidations}
                  tone="danger"
                />
                <MetricTile
                  label={t("reports.missingDueDate")}
                  value={filteredTotals.projectsWithoutLiquidationDueDate}
                  tone="danger"
                />
              </div>
            </CardContent>
          </Card>

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <Card className="overflow-hidden">
              <CardHeader>
                <SectionHeader
                  title={t("reports.provinceLiquidationSummary")}
                  description={t("reports.provinceLiquidationDescription")}
                />
              </CardHeader>
              <CardContent>
                <div className="min-w-0 overflow-hidden rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>{t("projects.province")}</TableHead>
                        <TableHead className="text-right">
                          {t("reports.projects")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.dostFunding")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.liquidated")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.unliquidated")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("budget.rate")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.pending")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.overdue")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredProvinceData.length === 0 ? (
                        <TableEmptyState
                          colSpan={8}
                          title={t("reports.noDataFound")}
                          description={t("reports.noProvinceMatches")}
                        />
                      ) : (
                        filteredProvinceData.map((province) => (
                          <TableRow key={province.province}>
                            <TableCell className="font-medium">
                              {provinceLabels[province.province] ||
                                province.province}
                            </TableCell>
                            <TableCell className="text-right">
                              {province.count.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(province.dostFunding)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(province.amountLiquidated)}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(province.unliquidatedBalance)}
                            </TableCell>
                            <TableCell className="text-right">
                              <span
                                className={
                                  province.liquidationRate >= 80
                                    ? "font-semibold text-green-600"
                                    : province.liquidationRate >= 50
                                      ? "font-semibold text-yellow-600"
                                      : "font-semibold text-red-600"
                                }
                              >
                                {province.liquidationRate}%
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              {province.pendingLiquidations.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right text-red-600">
                              {province.overdueLiquidations.toLocaleString()}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader>
                <SectionHeader
                  title={t("reports.followUpQueue")}
                  description={t("reports.operationalChecksFor", {
                    province: selectedProvinceLabel,
                  })}
                />
              </CardHeader>
              <CardContent className="space-y-3">
                <MetricTile
                  label={t("reports.pendingLiquidations")}
                  value={filteredTotals.pendingLiquidations}
                />
                <MetricTile
                  label={t("reports.overdueLiquidations")}
                  value={filteredTotals.overdueLiquidations}
                  tone="danger"
                />
                <MetricTile
                  label={t("reports.projectsMissingDueDate")}
                  value={filteredTotals.projectsWithoutLiquidationDueDate}
                  tone="danger"
                />
                <div className="grid gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className="justify-start"
                  >
                    <Link
                      href={projectListHref({
                        liquidationStatus: "FOR_LIQUIDATION",
                      })}
                    >
                      <ClipboardCheck className="mr-2 h-4 w-4" />
                      {t("reports.reviewForLiquidation")}
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="impact" className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <SectionHeader
                title={t("reports.stFellowBaseline")}
                description={baseline.impactBaseline}
              />
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MetricTile
                  label={t("reports.technologyProjects")}
                  value={impactSummary.technologyProjects}
                />
                <MetricTile
                  label={t("reports.technologiesDeployed")}
                  value={impactSummary.technologiesDeployed}
                />
                <MetricTile
                  label={t("reports.incomeChange")}
                  value={percentOrRecords(
                    impactSummary.averageIncomeChange,
                    impactSummary.incomeRecords,
                  )}
                />
                <MetricTile
                  label={t("reports.productionChange")}
                  value={percentOrRecords(
                    impactSummary.averageProductionChange,
                    impactSummary.productionRecords,
                  )}
                />
                <MetricTile
                  label={t("reports.employmentChange")}
                  value={percentOrRecords(
                    impactSummary.averageEmploymentChange,
                    impactSummary.employmentRecords,
                  )}
                />
                <MetricTile
                  label={t("reports.gidaProjects")}
                  value={impactSummary.gidaProjects}
                />
                <MetricTile
                  label={t("reports.conflictAreas")}
                  value={impactSummary.conflictAreaProjects}
                />
                <MetricTile
                  label={t("reports.marginalizedCommunities")}
                  value={impactSummary.marginalizedProjects}
                />
                <MetricTile
                  label={t("reports.communities")}
                  value={beneficiaryData.communities}
                />
                <MetricTile
                  label={t("reports.groups")}
                  value={beneficiaryData.groups}
                />
                <MetricTile
                  label={t("reports.individuals")}
                  value={beneficiaryData.individuals}
                />
                <MetricTile
                  label={t("reports.households")}
                  value={beneficiaryData.fourPs}
                />
              </div>
            </CardContent>
          </Card>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card className="overflow-hidden">
              <CardHeader>
                <SectionHeader title={t("reports.cestComponentAnalytics")} />
              </CardHeader>
              <CardContent>
                <div className="min-w-0 overflow-hidden rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>{t("reports.component")}</TableHead>
                        <TableHead className="text-right">
                          {t("reports.projects")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.beneficiaries")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.funding")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("common.actions")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scopedComponentAnalytics.length === 0 ? (
                        <TableEmptyState
                          colSpan={5}
                          title={t("reports.noComponentData")}
                          description={t("reports.noComponentDataDescription")}
                        />
                      ) : (
                        scopedComponentAnalytics.map((component) => (
                          <TableRow key={component.key}>
                            <TableCell className="font-medium">
                              {component.label}
                            </TableCell>
                            <TableCell className="text-right">
                              {component.projectCount.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              {component.beneficiaries.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(component.dostFunding)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="icon"
                                asChild
                                className="h-7 w-7"
                              >
                                <Link
                                  href={projectListHref({
                                    cestEntryPoint: component.projectFilter,
                                  })}
                                  aria-label={t("reports.openProjects", {
                                    label: component.label,
                                  })}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                  <span className="sr-only">
                                    {t("reports.openProjects", {
                                      label: component.label,
                                    })}
                                  </span>
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader>
                <SectionHeader title={t("reports.beneficiaryAnalytics")} />
              </CardHeader>
              <CardContent>
                <div className="min-w-0 overflow-hidden rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>{t("reports.beneficiary")}</TableHead>
                        <TableHead className="text-right">
                          {t("reports.projects")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.beneficiaries")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("reports.funding")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("common.actions")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scopedBeneficiaryAnalytics.length === 0 ? (
                        <TableEmptyState
                          colSpan={5}
                          title={t("reports.noBeneficiaryData")}
                          description={t(
                            "reports.noBeneficiaryDataDescription",
                          )}
                        />
                      ) : (
                        scopedBeneficiaryAnalytics.map((beneficiary) => (
                          <TableRow key={beneficiary.key}>
                            <TableCell className="font-medium">
                              {beneficiary.label}
                            </TableCell>
                            <TableCell className="text-right">
                              {beneficiary.projectCount.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              {beneficiary.beneficiaries.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(beneficiary.dostFunding)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="icon"
                                asChild
                                className="h-7 w-7"
                              >
                                <Link
                                  href={projectListHref({
                                    beneficiaryType: beneficiary.projectFilter,
                                  })}
                                  aria-label={t("reports.openProjects", {
                                    label: beneficiary.label,
                                  })}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                  <span className="sr-only">
                                    {t("reports.openProjects", {
                                      label: beneficiary.label,
                                    })}
                                  </span>
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="exports" className="min-w-0 space-y-4">
          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <SectionHeader
                  title={t("reports.provinceFundingLiquidation")}
                />
              </CardHeader>
              <CardContent>
                {provinceChartData.length === 0 ? (
                  <div className="flex h-[320px] items-center justify-center">
                    <EmptyState
                      title={t("reports.noChartData")}
                      description={t("reports.noProvinceMatches")}
                    />
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={provinceChartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={formatYAxis}
                      />
                      <RechartsTooltip content={<CustomTooltip />} />
                      <Legend />
                      <Bar
                        dataKey="funding"
                        fill="#10b981"
                        name={t("reports.funding")}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="liquidated"
                        fill="#0f766e"
                        name={t("reports.liquidated")}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="unliquidated"
                        fill="#f59e0b"
                        name={t("reports.unliquidatedBalance")}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <SectionHeader title={t("reports.yearTrend")} />
              </CardHeader>
              <CardContent>
                {yearData.length === 0 ? (
                  <div className="flex h-[320px] items-center justify-center">
                    <EmptyState
                      title={t("reports.noTrendData")}
                      description={t("reports.noYearlyRecords")}
                    />
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={320}>
                    <LineChart data={yearData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                      <YAxis
                        yAxisId="left"
                        tick={{ fontSize: 11 }}
                        tickFormatter={formatYAxis}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={{ fontSize: 11 }}
                        tickFormatter={formatYAxis}
                      />
                      <RechartsTooltip content={<CustomTooltip />} />
                      <Legend />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="count"
                        stroke="#3b82f6"
                        name={t("reports.projects")}
                        strokeWidth={2}
                      />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="beneficiaries"
                        stroke="#8b5cf6"
                        name={t("reports.beneficiaries")}
                        strokeWidth={2}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="funding"
                        stroke="#10b981"
                        name={t("reports.funding")}
                        strokeWidth={2}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="liquidated"
                        stroke="#0f766e"
                        name={t("reports.liquidated")}
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <SectionHeader
                title={t("reports.exportReports")}
                description={t("reports.exportReportsDescription")}
              />
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {visibleExportOptions.map((option) => (
                  <Button
                    key={option.id}
                    variant="outline"
                    className="justify-start"
                    size="sm"
                    disabled={
                      exportingId === option.id ||
                      filteredProvinceData.length === 0
                    }
                    onClick={() =>
                      handleExport(
                        option.id,
                        option.url,
                        `${option.id}-${new Date().toISOString().split("T")[0]}.${option.ext}`,
                      )
                    }
                  >
                    {exportingId === option.id ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <option.icon className="mr-2 h-4 w-4" />
                    )}
                    {option.label}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageLayout>
  );
}
