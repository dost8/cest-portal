"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "@/hooks/use-translation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";

interface DashboardTabsProps {
  overviewTab: React.ReactNode;
  financialTab: React.ReactNode;
  operationalTab: React.ReactNode;
  geographicalTab: React.ReactNode;
}

export function DashboardTabs({
  overviewTab,
  financialTab,
  operationalTab,
  geographicalTab,
}: DashboardTabsProps) {
  const [activeTab, setActiveTab] = useState("overview");
  const { t } = useTranslation();

  const tabs = [
    {
      id: "overview",
      label: t("dashboard.overview"),
      description: t("dashboard.tabs.overviewDescShort"),
    },
    {
      id: "financial",
      label: t("dashboard.financial"),
      description: t("dashboard.tabs.financialDescShort"),
    },
    {
      id: "operational",
      label: t("dashboard.operational"),
      description: t("dashboard.tabs.operationalDescShort"),
    },
    {
      id: "geographical",
      label: t("dashboard.geographical"),
      description: t("dashboard.tabs.geographicalDescShort"),
    },
  ];

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList
          className={`grid w-full grid-cols-2 sm:grid-cols-4 ${dashboardTabsListClassName}`}
        >
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              aria-label={tab.description}
              className={dashboardTabsTriggerClassName}
            >
              <span className="text-xs md:text-sm">{tab.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold">
                {t("dashboard.overviewTitle")}
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                {t("dashboard.overviewDesc")}
              </p>
            </div>
          </div>
          {overviewTab}
        </TabsContent>

        <TabsContent value="financial" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold">
                {t("dashboard.financialTitle")}
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                {t("dashboard.financialDesc")}
              </p>
            </div>
          </div>
          {financialTab}
        </TabsContent>

        <TabsContent value="operational" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold">
                {t("dashboard.operationalTitle")}
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                {t("dashboard.operationalDesc")}
              </p>
            </div>
          </div>
          {operationalTab}
        </TabsContent>

        <TabsContent value="geographical" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold">
                {t("dashboard.geographicalTitle")}
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                {t("dashboard.geographicalDesc")}
              </p>
            </div>
          </div>
          {geographicalTab}
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface QuickStatsProps {
  title: string;
  stats: Array<{
    label: string;
    value: string | number;
    change?: number;
    changeType?: "increase" | "decrease" | "neutral";
  }>;
}

export function QuickStats({ title, stats }: QuickStatsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => (
            <div key={index} className="space-y-2 p-3 rounded-lg bg-muted/30">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                {stat.label}
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xl sm:text-2xl font-bold">
                  {stat.value}
                </span>
                {stat.change !== undefined && (
                  <Badge
                    variant={
                      stat.changeType === "increase"
                        ? "default"
                        : stat.changeType === "decrease"
                          ? "destructive"
                          : "secondary"
                    }
                    className="text-xs"
                  >
                    {stat.changeType === "increase"
                      ? "+"
                      : stat.changeType === "decrease"
                        ? "-"
                        : ""}
                    {stat.change}%
                  </Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
