"use client";

import { useState, useMemo, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  Download,
  FolderOpen,
  PhilippinePeso,
  CheckCircle2,
  TrendingUp,
  Loader2,
} from "lucide-react";
import { provinces, provinceLabels } from "@/lib/types";
import { PageLayout } from "@/components/layout/page-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import type { ProvinceSummaryData } from "@/lib/province-summary-data";
import { formatCurrency } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";
import { chartTextColorClass } from "@/lib/csp-style-classes";

const formatYAxis = (value: number) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toString();
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-background border rounded-lg shadow-lg p-3">
        <p className="font-medium text-sm">{label}</p>
        {payload.map((entry: any, index: number) => (
          <p
            key={index}
            className={`text-sm ${chartTextColorClass(entry.color)}`}
          >
            {entry.name}: {entry.value?.toLocaleString()}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

interface ProvinceSummaryClientProps {
  summaryData: ProvinceSummaryData[];
  availableYears: number[];
}

const ENTRY_POINT_COLORS: Record<string, string> = {
  health: "#ef4444",
  economic: "#22c55e",
  drrm: "#f59e0b",
  environmental: "#06b6d4",
  hrd: "#8b5cf6",
};

export function ProvinceSummaryClient({
  summaryData,
  availableYears,
}: ProvinceSummaryClientProps) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [selectedProvince, setSelectedProvince] = useState<string>("ALL");
  const [selectedYear, setSelectedYear] = useState<string>("ALL");
  const [exporting, setExporting] = useState(false);

  // Filter by province
  const provinceFiltered = useMemo(() => {
    if (selectedProvince === "ALL") return summaryData;
    return summaryData.filter((d) => d.province === selectedProvince);
  }, [summaryData, selectedProvince]);

  const getProvinceLabel = (prov: string) => {
    if (!prov) return "Unknown";
    const normalized = prov.toUpperCase().replace(/\s+/g, "_");
    return provinceLabels[normalized as keyof typeof provinceLabels] || prov;
  };

  // Apply year filter — recalculate counts from yearlyData
  const filteredData = useMemo(() => {
    if (selectedYear === "ALL") return provinceFiltered;
    const year = parseInt(selectedYear);
    return provinceFiltered
      .map((d) => {
        const yearData = d.yearlyData.find((y) => y.year === year);
        if (!yearData) {
          return {
            ...d,
            totalProjects: 0,
            totalFunding: 0,
            dostFunding: 0,
            counterpartFunding: 0,
            actualUtilized: 0,
          };
        }
        return {
          ...d,
          totalProjects: yearData.projects,
          totalFunding: yearData.funding,
          actualUtilized: yearData.utilized,
        };
      })
      .filter((d) => d.totalProjects > 0);
  }, [provinceFiltered, selectedYear]);

  const chartData = useMemo(() => {
    return filteredData.map((d) => ({
      ...d,
      provinceLabel: getProvinceLabel(d.province),
    }));
  }, [filteredData]);

  const totalStats = useMemo(
    () =>
      filteredData.reduce(
        (acc, province) => ({
          totalProjects: acc.totalProjects + province.totalProjects,
          totalFunding: acc.totalFunding + province.totalFunding,
          dostFunding: acc.dostFunding + province.dostFunding,
          counterpartFunding:
            acc.counterpartFunding + province.counterpartFunding,
          actualUtilized: acc.actualUtilized + province.actualUtilized,
          unliquidatedCount: acc.unliquidatedCount + province.unliquidatedCount,
          timeLapsedCount: acc.timeLapsedCount + province.timeLapsedCount,
          partialLiquidationCount:
            acc.partialLiquidationCount + province.partialLiquidationCount,
          liquidatedCount: acc.liquidatedCount + province.liquidatedCount,
          terminatedCount: acc.terminatedCount + province.terminatedCount,
          forDonationCount: acc.forDonationCount + province.forDonationCount,
          donatedCount: acc.donatedCount + province.donatedCount,
          ongoingCount: acc.ongoingCount + province.ongoingCount,
          completedCount: acc.completedCount + province.completedCount,
        }),
        {
          totalProjects: 0,
          totalFunding: 0,
          dostFunding: 0,
          counterpartFunding: 0,
          actualUtilized: 0,
          unliquidatedCount: 0,
          timeLapsedCount: 0,
          partialLiquidationCount: 0,
          liquidatedCount: 0,
          terminatedCount: 0,
          forDonationCount: 0,
          donatedCount: 0,
          ongoingCount: 0,
          completedCount: 0,
        },
      ),
    [filteredData],
  );

  const entryPointData = useMemo(
    () =>
      Object.entries(ENTRY_POINT_COLORS).map(([key, color]) => ({
        name: key.charAt(0).toUpperCase() + key.slice(1),
        value: filteredData.reduce(
          (sum, d) => sum + d.entryPoints[key as keyof typeof d.entryPoints],
          0,
        ),
        fill: color,
      })),
    [filteredData],
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams({ format: "xlsx" });
      if (selectedProvince !== "ALL") params.set("province", selectedProvince);
      if (selectedYear !== "ALL") params.set("year", selectedYear);
      const url = `/api/export/projects?${params.toString()}`;
      const link = document.createElement("a");
      link.href = url;
      link.download = `province-summary-${new Date().toISOString().split("T")[0]}.xlsx`;
      link.click();
    } finally {
      setTimeout(() => setExporting(false), 2000);
    }
  };

  const utilizationRate =
    totalStats.totalFunding > 0
      ? ((totalStats.actualUtilized / totalStats.totalFunding) * 100).toFixed(1)
      : "0.0";

  const kpiCards = [
    {
      title: t("reports.totalProjects"),
      value: totalStats.totalProjects,
      icon: FolderOpen,
      ...KPI_COLORS.total,
    },
    {
      title: t("reports.totalFunding"),
      value: formatCurrency(totalStats.totalFunding),
      icon: PhilippinePeso,
      ...KPI_COLORS.success,
    },
    {
      title: t("reports.liquidated"),
      value: totalStats.liquidatedCount,
      icon: CheckCircle2,
      ...KPI_COLORS.purple,
    },
    {
      title: t("reports.utilizationRate"),
      value: `${utilizationRate}%`,
      icon: TrendingUp,
      ...KPI_COLORS.orange,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("reports.provinceSummaryTitle"),
        description: t("reports.provinceSummaryDescription"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Download className="h-4 w-4 mr-2" />
              )}
              {t("quarterly.exportExcel")}
            </Button>
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
            <div className="min-w-0 space-y-2">
              <Label>{t("projects.province")}</Label>
              <Select
                value={selectedProvince}
                onValueChange={setSelectedProvince}
              >
                <SelectTrigger className="w-full lg:w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">
                    {t("dashboard.filters.allProvinces")}
                  </SelectItem>
                  {provinces.map((province) => (
                    <SelectItem key={province} value={province}>
                      {provinceLabels[province]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label>{t("projects.year")}</Label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-full lg:w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">
                    {t("dashboard.filters.allYears")}
                  </SelectItem>
                  {availableYears.map((year) => (
                    <SelectItem key={year} value={year.toString()}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("reports.charts.projectsByProvince")}</CardTitle>
          </CardHeader>
          <CardContent>
            {!mounted ? (
              <div className="bg-muted rounded animate-pulse h-[300px]" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="provinceLabel" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={formatYAxis} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar
                    dataKey="totalProjects"
                    fill="#3b82f6"
                    name={t("reports.projects")}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("reports.cestEntryPointsDistribution")}</CardTitle>
          </CardHeader>
          <CardContent>
            {!mounted ? (
              <div className="bg-muted rounded animate-pulse h-[300px]" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={entryPointData}
                    cx="50%"
                    cy="45%"
                    labelLine={false}
                    label={({ name, percent }) =>
                      `${name} ${((percent || 0) * 100).toFixed(0)}%`
                    }
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {entryPointData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detailed Table */}
      <Card>
        <CardHeader>
          <CardTitle>{t("reports.provinceDetails")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("projects.province")}</TableHead>
                  <TableHead>{t("reports.totalProjects")}</TableHead>
                  <TableHead>{t("reports.dostFunding")}</TableHead>
                  <TableHead>{t("budget.fields.counterpart")}</TableHead>
                  <TableHead>{t("reports.totalFunding")}</TableHead>
                  <TableHead>{t("reports.utilized")}</TableHead>
                  <TableHead>{t("reports.utilizationRate")}</TableHead>
                  <TableHead>{t("reports.liquidated")}</TableHead>
                  <TableHead>{t("reports.ongoing")}</TableHead>
                  <TableHead>{t("reports.completed")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.map((province) => (
                  <TableRow key={province.province}>
                    <TableCell className="font-medium">
                      {getProvinceLabel(province.province)}
                    </TableCell>
                    <TableCell>{province.totalProjects}</TableCell>
                    <TableCell>
                      {formatCurrency(province.dostFunding)}
                    </TableCell>
                    <TableCell>
                      {formatCurrency(province.counterpartFunding)}
                    </TableCell>
                    <TableCell>
                      {formatCurrency(province.totalFunding)}
                    </TableCell>
                    <TableCell>
                      {formatCurrency(province.actualUtilized)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {province.totalFunding > 0
                          ? (
                              (province.actualUtilized /
                                province.totalFunding) *
                              100
                            ).toFixed(1)
                          : "0.0"}
                        %
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="default">
                        {province.liquidatedCount}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{province.ongoingCount}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{province.completedCount}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredData.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={10}
                      className="text-center text-muted-foreground py-8"
                    >
                      {t("reports.noDataForFilters")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </PageLayout>
  );
}
