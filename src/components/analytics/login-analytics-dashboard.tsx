"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  Users,
  Shield,
  AlertTriangle,
  TrendingUp,
  Clock,
  MapPin,
  Smartphone,
  Monitor,
  Tablet,
} from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { chartTextColorClass } from "@/lib/csp-style-classes";

interface LoginAnalytics {
  totalLogins: number;
  uniqueUsers: number;
  failedAttempts: number;
  mfaUsage: number;
  avgSessionDuration: number;
  topLocations: Array<{ location: string; count: number }>;
  deviceBreakdown: Array<{ device: string; count: number; percentage: number }>;
  dailyLogins: Array<{ date: string; logins: number; failures: number }>;
  securityEvents: Array<{
    type: string;
    count: number;
    severity: "low" | "medium" | "high";
  }>;
  recentActivity: Array<{
    user: string;
    action: string;
    time: string;
    location: string;
    device: string;
  }>;
}

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884d8"];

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

const deviceIcons = {
  Desktop: Monitor,
  Mobile: Smartphone,
  Tablet: Tablet,
};

export function LoginAnalyticsDashboard() {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [analytics, setAnalytics] = useState<LoginAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<"7d" | "30d" | "90d">("7d");

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/analytics/login?range=${timeRange}`,
      );
      const data = await response.json();
      setAnalytics(data);
    } catch (error) {
      logger.error("Failed to fetch analytics:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <div className="h-24 bg-gray-200 rounded-lg" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <Card>
        <CardContent className="p-6">
          <p className="text-center text-muted-foreground">
            {t("analytics.login.loadFailed")}
          </p>
        </CardContent>
      </Card>
    );
  }

  const successRate =
    analytics.totalLogins > 0
      ? (
          ((analytics.totalLogins - analytics.failedAttempts) /
            analytics.totalLogins) *
          100
        ).toFixed(1)
      : "0";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">{t("analytics.login.title")}</h2>
          <p className="text-muted-foreground">
            {t("analytics.login.description")}
          </p>
        </div>
        <div className="flex gap-2">
          {(["7d", "30d", "90d"] as const).map((range) => (
            <Button
              key={range}
              variant={timeRange === range ? "default" : "outline"}
              size="sm"
              onClick={() => setTimeRange(range)}
            >
              {range === "7d"
                ? t("analytics.login.range7d")
                : range === "30d"
                  ? t("analytics.login.range30d")
                  : t("analytics.login.range90d")}
            </Button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("analytics.login.totalLogins")}
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {analytics.totalLogins.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("analytics.login.uniqueUsers", {
                count: analytics.uniqueUsers,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("analytics.login.successRate")}
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{successRate}%</div>
            <p className="text-xs text-muted-foreground">
              {t("analytics.login.failedAttempts", {
                count: analytics.failedAttempts,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("analytics.login.mfaUsage")}
            </CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics.mfaUsage}%</div>
            <p className="text-xs text-muted-foreground">
              {t("analytics.login.twoFactor")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t("analytics.login.avgSession")}
            </CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(analytics.avgSessionDuration)}m
            </div>
            <p className="text-xs text-muted-foreground">
              {t("analytics.login.averageDuration")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Login Trends */}
        {!mounted ? (
          <Card>
            <CardContent className="p-6">
              <div className="bg-muted rounded animate-pulse h-[300px]" />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t("analytics.login.dailyTrends")}</CardTitle>
              <CardDescription>
                {t("analytics.login.dailyTrendsDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={analytics.dailyLogins}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={formatYAxis} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="logins"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    name={t("analytics.login.successfulLogins")}
                  />
                  <Line
                    type="monotone"
                    dataKey="failures"
                    stroke="#ef4444"
                    strokeWidth={2}
                    name={t("analytics.login.failedAttemptsLabel")}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}
        {/* Device Breakdown */}
        {!mounted ? (
          <Card>
            <CardContent className="p-6">
              <div className="bg-muted rounded animate-pulse h-[300px]" />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t("analytics.login.deviceBreakdown")}</CardTitle>
              <CardDescription>
                {t("analytics.login.deviceBreakdownDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={analytics.deviceBreakdown}
                    cx="50%"
                    cy="45%"
                    labelLine={false}
                    label={({ payload }: any) =>
                      `${payload.device}: ${payload.percentage}%`
                    }
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                  >
                    {analytics.deviceBreakdown.map((entry, index) => (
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
            </CardContent>
          </Card>
        )}
      </div>

      {/* Security Events */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            {t("analytics.login.securityEvents")}
          </CardTitle>
          <CardDescription>
            {t("analytics.login.securityEventsDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {analytics.securityEvents.map((event, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 border rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      event.severity === "high"
                        ? "destructive"
                        : event.severity === "medium"
                          ? "default"
                          : "secondary"
                    }
                  >
                    {event.severity.toUpperCase()}
                  </Badge>
                  <span className="font-medium">{event.type}</span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {t("analytics.login.occurrences", { count: event.count })}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Top Locations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              {t("analytics.login.topLocations")}
            </CardTitle>
            <CardDescription>
              {t("analytics.login.topLocationsDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {analytics.topLocations.map((location, index) => (
                <div key={index} className="flex items-center justify-between">
                  <span className="text-sm">{location.location}</span>
                  <Badge variant="outline">
                    {t("analytics.login.logins", { count: location.count })}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle>{t("users.recentActivity")}</CardTitle>
            <CardDescription>
              {t("analytics.login.recentActivityDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {analytics.recentActivity.map((activity, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between text-sm"
                >
                  <div>
                    <p className="font-medium">{activity.user}</p>
                    <p className="text-muted-foreground">{activity.action}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted-foreground">{activity.time}</p>
                    <p className="text-xs">{activity.location}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
