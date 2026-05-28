"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  Bell,
  Send,
  CheckCircle2,
  AlertTriangle,
  Mail,
  TrendingUp,
  Calendar,
  Filter,
  RefreshCw,
} from "lucide-react";
import { subDays } from "date-fns";
import { PageLayout } from "@/components/layout/page-layout";
import { NOTIFICATION_COLORS } from "@/components/layout/ui-constants";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";
import {
  chartBgColorClass,
  chartTextColorClass,
} from "@/lib/csp-style-classes";

interface AnalyticsData {
  totalNotifications: number;
  sentNotifications: number;
  failedNotifications: number;
  deliveryRate: number;
  channelBreakdown: Array<{
    channel: string;
    count: number;
    percentage: number;
  }>;
  typeBreakdown: Array<{ type: string; count: number; percentage: number }>;
  dailyTrends: Array<{ date: string; sent: number; failed: number }>;
  hourlyTrends: Array<{ hour: string; sent: number; failed: number }>;
}

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8"];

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

type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

const formatNotificationChannel = (channel: string, t: Translate) => {
  if (channel === "EMAIL") return t("notif.analytics.channelEmail");
  if (channel === "IN_APP") return t("notif.analytics.channelInApp");
  return channel;
};

export function NotificationAnalytics() {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange] = useState({
    from: subDays(new Date(), 30),
    to: new Date(),
  });
  const [selectedChannel, setSelectedChannel] = useState("all");

  const fetchAnalyticsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        from: dateRange.from.toISOString(),
        to: dateRange.to.toISOString(),
        channel: selectedChannel,
      });

      const response = await fetch(`/api/notifications/analytics?${params}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch analytics (${response.status})`);
      }
      const data = await response.json();
      setAnalyticsData(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("notif.analytics.fetchFailed");
      setError(message);
      logger.error("Failed to fetch analytics data:", err);
    } finally {
      setLoading(false);
    }
  }, [dateRange, selectedChannel, t]);

  useEffect(() => {
    fetchAnalyticsData();
  }, [fetchAnalyticsData]);

  if (loading && !analyticsData) {
    return (
      <PageLayout
        header={{
          title: t("notif.analytics.title"),
          description: t("notif.analytics.description"),
        }}
        kpiCards={[]}
      >
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground">
            {t("notif.analytics.loading")}
          </div>
        </div>
      </PageLayout>
    );
  }

  if (error && !analyticsData) {
    return (
      <PageLayout
        header={{
          title: t("notif.analytics.title"),
          description: t("notif.analytics.description"),
        }}
        kpiCards={[]}
      >
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <AlertTriangle className="h-8 w-8 text-destructive" />
          <p className="text-destructive">{error}</p>
          <Button variant="outline" onClick={fetchAnalyticsData}>
            <RefreshCw className="mr-2 h-4 w-4" />
            {t("notif.analytics.retry")}
          </Button>
        </div>
      </PageLayout>
    );
  }

  if (!analyticsData) return null;

  const kpiCards = [
    {
      title: t("notif.analytics.totalNotifications"),
      value: analyticsData.totalNotifications.toLocaleString(),
      icon: Bell,
      color: NOTIFICATION_COLORS.kpi.total.icon,
      bg: NOTIFICATION_COLORS.kpi.total.bg,
    },
    {
      title: t("notif.analytics.deliveryRate"),
      value: `${analyticsData.deliveryRate.toFixed(1)}%`,
      icon: CheckCircle2,
      color: NOTIFICATION_COLORS.kpi.sent.icon,
      bg: NOTIFICATION_COLORS.kpi.sent.bg,
    },
    {
      title: t("notif.analytics.failedNotifications"),
      value: analyticsData.failedNotifications.toLocaleString(),
      icon: AlertTriangle,
      color: NOTIFICATION_COLORS.kpi.failed.icon,
      bg: NOTIFICATION_COLORS.kpi.failed.bg,
    },
    {
      title: t("notif.analytics.emailNotifications"),
      value:
        analyticsData.channelBreakdown
          .find((c) => c.channel === "EMAIL")
          ?.count.toLocaleString() || "0",
      icon: Mail,
      color: NOTIFICATION_COLORS.kpi.email.icon,
      bg: NOTIFICATION_COLORS.kpi.email.bg,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("notif.analytics.title"),
        description: t("notif.analytics.description"),
        actions: (
          <div className="flex gap-2">
            <Select value={selectedChannel} onValueChange={setSelectedChannel}>
              <SelectTrigger className="w-40">
                <SelectValue
                  placeholder={t("notif.analytics.filterByChannel")}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("notif.analytics.allChannels")}
                </SelectItem>
                <SelectItem value="EMAIL">
                  {t("notif.analytics.channelEmail")}
                </SelectItem>
                <SelectItem value="IN_APP">
                  {t("notif.analytics.channelInApp")}
                </SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={fetchAnalyticsData}>
              <Filter className="mr-2 h-4 w-4" />
              {t("notif.analytics.applyFilters")}
            </Button>
          </div>
        ),
      }}
      kpiCards={kpiCards}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {!mounted ? (
          <>
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="bg-muted rounded animate-pulse h-[300px]" />
                </CardContent>
              </Card>
            ))}
          </>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-5 w-5" />
                  {t("notif.analytics.dailyTrends")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  role="img"
                  aria-label={t("notif.analytics.dailyTrendsAria")}
                >
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={analyticsData.dailyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={formatYAxis}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="sent"
                        stroke="#22c55e"
                        strokeWidth={2}
                        name={t("notif.analytics.sent")}
                      />
                      <Line
                        type="monotone"
                        dataKey="failed"
                        stroke="#ef4444"
                        strokeWidth={2}
                        name={t("notif.analytics.failed")}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Send className="h-5 w-5" />
                  {t("notif.analytics.channelDistribution")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  role="img"
                  aria-label={t("notif.analytics.channelDistributionAria")}
                >
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={analyticsData.channelBreakdown}
                        cx="50%"
                        cy="45%"
                        label={(entry: any) =>
                          `${formatNotificationChannel(entry.payload.channel, t)}: ${entry.payload.percentage}%`
                        }
                        labelLine={false}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="count"
                      >
                        {analyticsData.channelBreakdown.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Calendar className="h-5 w-5" />
                  {t("notif.analytics.hourlyPatterns")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  role="img"
                  aria-label={t("notif.analytics.hourlyPatternsAria")}
                >
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={analyticsData.hourlyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="hour" tick={{ fontSize: 11 }} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={formatYAxis}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend />
                      <Bar
                        dataKey="sent"
                        fill="#22c55e"
                        name={t("notif.analytics.sent")}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="failed"
                        fill="#ef4444"
                        name={t("notif.analytics.failed")}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t("notif.analytics.notificationTypes")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {analyticsData.typeBreakdown.map((type, index) => (
                    <div
                      key={type.type}
                      className="flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-3 h-3 rounded-full ${chartBgColorClass(COLORS[index % COLORS.length])}`}
                        />
                        <span className="text-sm font-medium">
                          {type.type.replace(/_/g, " ")}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{type.count}</Badge>
                        <span className="text-sm text-muted-foreground">
                          {type.percentage}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageLayout>
  );
}
