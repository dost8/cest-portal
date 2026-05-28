"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  TrendingUp,
  TrendingDown,
  Users,
  MapPin,
  Calendar,
  DollarSign,
  Target,
  Award,
  AlertTriangle,
} from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { formatCurrency } from "@/lib/utils";

interface ProjectMetricsProps {
  projects: any[];
  className?: string;
}

export function ProjectMetrics({ projects, className }: ProjectMetricsProps) {
  const { t } = useTranslation();
  const totalProjects = projects.length;
  const completedProjects = projects.filter(
    (p) => p.status === "COMPLETED",
  ).length;
  const ongoingProjects = projects.filter((p) => p.status === "ONGOING").length;
  const totalFunding = projects.reduce(
    (sum, p) => sum + (p.dostFunding || 0),
    0,
  );
  const totalDisbursed = projects.reduce(
    (sum, p) => sum + (p.amountLiquidated || 0),
    0,
  );
  const projectsWithGeo = projects.filter(
    (p) => p.latitude && p.longitude,
  ).length;
  const totalBeneficiaries = projects.reduce(
    (sum, p) => sum + (p.noOfIndividualBeneficiaries || 0),
    0,
  );
  const overdueProjects = projects.filter((p) => {
    if (!p.liquidationDueDate) return false;
    return (
      new Date(p.liquidationDueDate) < new Date() && p.status === "ONGOING"
    );
  }).length;

  const utilizationRate =
    totalFunding > 0 ? (totalDisbursed / totalFunding) * 100 : 0;
  const completionRate =
    totalProjects > 0 ? (completedProjects / totalProjects) * 100 : 0;
  const geoTaggingRate =
    totalProjects > 0 ? (projectsWithGeo / totalProjects) * 100 : 0;

  const currentYear = new Date().getFullYear();
  const thisYearProjects = projects.filter(
    (p) => p.year === currentYear,
  ).length;
  const lastYearProjects = projects.filter(
    (p) => p.year === currentYear - 1,
  ).length;
  const yearOverYearGrowth =
    lastYearProjects > 0
      ? ((thisYearProjects - lastYearProjects) / lastYearProjects) * 100
      : 0;

  const prevYearFunding = projects
    .filter((p) => p.year === currentYear - 1)
    .reduce((sum, p) => sum + (p.dostFunding || 0), 0);
  const fundingGrowth =
    prevYearFunding > 0
      ? ((totalFunding - prevYearFunding) / prevYearFunding) * 100
      : 0;

  const prevYearDisbursed = projects
    .filter((p) => p.year === currentYear - 1)
    .reduce((sum, p) => sum + (p.amountLiquidated || 0), 0);
  const prevYearFundingForUtil = projects
    .filter((p) => p.year === currentYear - 1)
    .reduce((sum, p) => sum + (p.dostFunding || 0), 0);
  const prevUtilRate =
    prevYearFundingForUtil > 0
      ? (prevYearDisbursed / prevYearFundingForUtil) * 100
      : 0;
  const utilizationGrowth =
    prevUtilRate > 0 ? utilizationRate - prevUtilRate : 0;

  const prevGeoTagged = projects.filter(
    (p) => p.year === currentYear - 1 && p.latitude && p.longitude,
  ).length;
  const prevYearTotal = lastYearProjects;
  const prevGeoRate =
    prevYearTotal > 0 ? (prevGeoTagged / prevYearTotal) * 100 : 0;
  const geoGrowth = prevGeoRate > 0 ? geoTaggingRate - prevGeoRate : 0;

  // Province distribution
  const provinceDistribution = projects.reduce(
    (acc, project) => {
      acc[project.province] = (acc[project.province] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const topProvinces = Object.entries(provinceDistribution)
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 3) as [string, number][];

  // CEST Entry Points distribution
  const cestDistribution = {
    health: projects.filter((p) => p.cestHealth).length,
    economic: projects.filter((p) => p.cestEconomic).length,
    drrm: projects.filter((p) => p.cestDrrm).length,
    environmental: projects.filter((p) => p.cestEnvironmental).length,
    hrd: projects.filter((p) => p.cestHrd).length,
  };

  const metrics = [
    {
      title: t("projects.metrics.totalProjects"),
      value: totalProjects.toLocaleString(),
      change: yearOverYearGrowth,
      changeLabel: t("projects.metrics.vsLastYear"),
      icon: Target,
      color: "text-blue-600",
      bgColor: "bg-blue-50",
    },
    {
      title: t("projects.metrics.completionRate"),
      value: `${completionRate.toFixed(1)}%`,
      change: completionRate,
      changeLabel: t("projects.metrics.ofAllProjects"),
      icon: Award,
      color: "text-green-600",
      bgColor: "bg-green-50",
    },
    {
      title: t("projects.metrics.totalDostFunding"),
      value: formatCurrency(totalFunding),
      change: parseFloat(fundingGrowth.toFixed(1)),
      changeLabel: t("projects.metrics.vsLastYear"),
      icon: DollarSign,
      color: "text-purple-600",
      bgColor: "bg-purple-50",
    },
    {
      title: t("projects.metrics.beneficiaries"),
      value: totalBeneficiaries.toLocaleString(),
      change: parseFloat(yearOverYearGrowth.toFixed(1)),
      changeLabel: t("projects.metrics.projectGrowthVsLastYear"),
      icon: Users,
      color: "text-orange-600",
      bgColor: "bg-orange-50",
    },
    {
      title: t("projects.metrics.geoTagged"),
      value: `${geoTaggingRate.toFixed(1)}%`,
      change: parseFloat(geoGrowth.toFixed(1)),
      changeLabel: t("projects.metrics.vsLastYear"),
      icon: MapPin,
      color: "text-teal-600",
      bgColor: "bg-teal-50",
    },
  ];

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {metrics.map((metric, index) => {
          const Icon = metric.icon;
          const isPositive = metric.change > 0;

          return (
            <Card key={index}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between space-y-0 pb-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    {metric.title}
                  </h3>
                  <div className={`p-2 rounded-full ${metric.bgColor}`}>
                    <Icon className={`h-4 w-4 ${metric.color}`} />
                  </div>
                </div>
                <div>
                  <p className="text-2xl font-bold">{metric.value}</p>
                  <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                    {isPositive ? (
                      <TrendingUp className="h-3 w-3 text-green-600" />
                    ) : (
                      <TrendingDown className="h-3 w-3 text-red-600" />
                    )}
                    <span
                      className={isPositive ? "text-green-600" : "text-red-600"}
                    >
                      {Math.abs(metric.change)}%
                    </span>
                    <span>{metric.changeLabel}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Overview */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5" />
              {t("projects.metrics.statusOverview")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {t("projects.status.ongoing")}
                </span>
                <div className="flex items-center gap-2">
                  <Progress
                    value={(ongoingProjects / totalProjects) * 100}
                    className="w-20 h-2"
                  />
                  <span className="text-sm text-muted-foreground w-8">
                    {ongoingProjects}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {t("projects.status.completed")}
                </span>
                <div className="flex items-center gap-2">
                  <Progress
                    value={(completedProjects / totalProjects) * 100}
                    className="w-20 h-2"
                  />
                  <span className="text-sm text-muted-foreground w-8">
                    {completedProjects}
                  </span>
                </div>
              </div>
              {overdueProjects > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-red-600 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    {t("projects.metrics.overdue")}
                  </span>
                  <Badge variant="destructive" className="text-xs">
                    {overdueProjects}
                  </Badge>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Top Provinces */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              {t("projects.metrics.topProvinces")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {topProvinces.map(([province, count], index) => (
                <div
                  key={province}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">#{index + 1}</span>
                    <span className="text-sm">{province}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Progress
                      value={(count / totalProjects) * 100}
                      className="w-16 h-2"
                    />
                    <span className="text-sm text-muted-foreground w-6">
                      {count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* CEST Entry Points */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5" />
              {t("projects.metrics.cestEntryPoints")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(cestDistribution).map(([entry, count]) => {
                const percentage =
                  totalProjects > 0 ? (count / totalProjects) * 100 : 0;
                const labels = {
                  health: t("projects.metrics.entry.health"),
                  economic: t("projects.metrics.entry.economic"),
                  drrm: t("projects.metrics.entry.drrm"),
                  environmental: t("projects.metrics.entry.environmental"),
                  hrd: t("projects.metrics.entry.hrd"),
                };

                return (
                  <div
                    key={entry}
                    className="flex items-center justify-between"
                  >
                    <span className="text-sm">
                      {labels[entry as keyof typeof labels]}
                    </span>
                    <div className="flex items-center gap-2">
                      <Progress value={percentage} className="w-16 h-2" />
                      <span className="text-sm text-muted-foreground w-6">
                        {count}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Funding Utilization */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              {t("projects.metrics.fundingUtilization")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {t("projects.metrics.totalAllocated")}
                </span>
                <span className="text-sm font-bold">
                  {formatCurrency(totalFunding)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {t("projects.metrics.amountDisbursed")}
                </span>
                <span className="text-sm font-bold">
                  {formatCurrency(totalDisbursed)}
                </span>
              </div>
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">
                    {t("projects.metrics.utilizationRate")}
                  </span>
                  <span className="text-sm font-bold">
                    {utilizationRate.toFixed(1)}%
                  </span>
                </div>
                <Progress value={utilizationRate} className="h-3" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
