"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  Area,
  AreaChart,
  Treemap,
} from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import {
  chartTextColorClass,
  percentWidthClass,
  pixelHeightClass,
} from "@/lib/csp-style-classes";
import { formatCurrency } from "@/lib/utils";
import Link from "next/link";

interface ChartDataPoint {
  [key: string]: unknown;
  name: string;
  drillDownValue?: string;
  value?: number;
  count?: number;
  funding?: number;
  counterpart?: number;
  dost?: number;
  invested?: number;
  utilized?: number;
  unexpended?: number;
  trend?: number;
  status?: string;
  year?: number;
  unliquidatedOngoing?: number;
  timeLapsed?: number;
  partialLiquidation?: number;
  liquidated?: number;
  terminated?: number;
  health?: number;
  economic?: number;
  drrm?: number;
  environmental?: number;
  hrd?: number;
  fill?: string;
}

interface ChartSeriesConfig {
  dataKey: keyof ChartDataPoint | string;
  name: string;
  color: string;
}

interface EnhancedChartProps {
  title: string;
  data: ChartDataPoint[];
  type: "bar" | "pie" | "line" | "area" | "treemap";
  colors?: Record<string, string>;
  height?: number;
  drillDownPath?: string;
  showTrend?: boolean;
  stackedSeries?: ChartSeriesConfig[];
  horizontal?: boolean;
}

const formatYAxis = (value: number) => {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toString();
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const rawValue = payload[0]?.value ?? payload[0]?.payload?.value;
    const effectiveLabel =
      label ?? payload[0]?.name ?? payload[0]?.payload?.name;

    return (
      <div className="bg-background border rounded-lg shadow-lg p-3">
        <p className="font-medium">{effectiveLabel}</p>
        {payload.map((entry: any, index: number) => (
          <p
            key={index}
            className={`text-sm ${chartTextColorClass(entry.color)}`}
          >
            {entry.name}:{" "}
            {entry.name.includes("unding") ||
            entry.name.includes("Invested") ||
            entry.name.includes("Utilized") ||
            entry.name.includes("DOST") ||
            entry.name.includes("Counterpart")
              ? formatCurrency(entry.value)
              : Number(entry.value ?? rawValue).toLocaleString()}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const RADIAN = Math.PI / 180;
const subscribeToClientSnapshot = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function useIsClient() {
  return useSyncExternalStore(
    subscribeToClientSnapshot,
    getClientSnapshot,
    getServerSnapshot,
  );
}

const renderPieLabel = (props: any) => {
  const { cx, cy, midAngle, outerRadius, percent, name } = props;

  const radius = outerRadius + 26;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  const textAnchor = x > cx ? "start" : "end";

  return (
    <text
      x={x}
      y={y}
      fill="currentColor"
      textAnchor={textAnchor}
      dominantBaseline="central"
      fontSize={13}
      fontWeight={600}
    >
      <tspan x={x} dy="-0.2em">
        {name}
      </tspan>
      <tspan x={x} dy="1.2em">{`${(percent * 100).toFixed(1)}%`}</tspan>
    </text>
  );
};

const StatusTreemapCell = (props: any) => {
  const { x, y, width, height, name, value, colors } = props;
  const fill = colors?.[name] || "#64748b";
  const showLabel = width > 96 && height > 52;
  const showValue = width > 72 && height > 34;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={8}
        ry={8}
        fill={fill}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth={2}
      />
      {showLabel && (
        <text
          x={x + 10}
          y={y + 20}
          fill="#ffffff"
          fontSize={12}
          fontWeight={700}
        >
          {name}
        </text>
      )}
      {showValue && (
        <text
          x={x + 10}
          y={showLabel ? y + 40 : y + 22}
          fill="#ffffff"
          fontSize={14}
          fontWeight={800}
        >
          {Number(value || 0).toLocaleString()}
        </text>
      )}
    </g>
  );
};

const TrendIndicator = ({ trend }: { trend?: number }) => {
  if (!trend) return null;

  const isPositive = trend > 0;
  const isNeutral = trend === 0;

  return (
    <div
      className={`flex items-center gap-1 text-sm ${
        isPositive
          ? "text-green-600"
          : isNeutral
            ? "text-gray-600"
            : "text-red-600"
      }`}
    >
      {isPositive ? (
        <TrendingUp className="h-4 w-4" />
      ) : isNeutral ? (
        <Minus className="h-4 w-4" />
      ) : (
        <TrendingDown className="h-4 w-4" />
      )}
      <span>{Math.abs(trend).toFixed(1)}%</span>
    </div>
  );
};

const ClickableBar = (props: any) => {
  const { fill, x, y, width, height, payload, drillDownPath } = props;

  if (drillDownPath) {
    const queryValue = payload.drillDownValue ?? payload.name;
    return (
      <Link
        href={`${drillDownPath}?province=${encodeURIComponent(queryValue)}`}
      >
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill={fill}
          className="cursor-pointer hover:opacity-80 transition-opacity"
        />
      </Link>
    );
  }

  return <rect x={x} y={y} width={width} height={height} fill={fill} />;
};

export function EnhancedChart({
  title,
  data,
  type,
  colors = {},
  height = 300,
  drillDownPath,
  showTrend = false,
  stackedSeries,
  horizontal = false,
}: EnhancedChartProps) {
  const mounted = useIsClient();
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 640px)");
    const updateCompactState = () => setIsCompact(mediaQuery.matches);

    updateCompactState();
    mediaQuery.addEventListener("change", updateCompactState);
    return () => mediaQuery.removeEventListener("change", updateCompactState);
  }, []);

  const chartHeight = isCompact ? Math.max(240, Math.min(height, 300)) : height;
  const tickSize = isCompact ? 10 : 11;
  const yAxisWidth = isCompact ? 34 : 40;
  const wideYAxisWidth = isCompact ? 44 : 55;
  const categoryAxisWidth = isCompact ? 72 : 88;

  const renderChart = () => {
    switch (type) {
      case "bar": {
        const hasMultipleSeries = data.some(
          (d) => d.dost !== undefined || d.counterpart !== undefined,
        );
        const hasProjectStatusData = data.some(
          (d) => d.unliquidatedOngoing !== undefined,
        );
        const hasStackedSeries = Boolean(
          stackedSeries && stackedSeries.length > 0,
        );

        if (hasStackedSeries) {
          return (
            <ResponsiveContainer width="100%" height={chartHeight}>
              <BarChart
                data={data}
                layout={horizontal ? "vertical" : "horizontal"}
                margin={
                  horizontal
                    ? { top: 8, right: 16, left: 16, bottom: 8 }
                    : undefined
                }
              >
                <CartesianGrid strokeDasharray="3 3" />
                {horizontal ? (
                  <>
                    <XAxis
                      type="number"
                      tick={{ fontSize: tickSize }}
                      tickFormatter={formatYAxis}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={categoryAxisWidth}
                      tick={{ fontSize: tickSize }}
                      interval={0}
                    />
                  </>
                ) : (
                  <>
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: tickSize }}
                      interval={isCompact ? "preserveStartEnd" : 0}
                    />
                    <YAxis
                      width={yAxisWidth}
                      tick={{ fontSize: tickSize }}
                      tickFormatter={formatYAxis}
                    />
                  </>
                )}
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                {stackedSeries?.map((series, index) => (
                  <Bar
                    key={String(series.dataKey)}
                    dataKey={series.dataKey}
                    stackId="stack"
                    fill={series.color}
                    name={series.name}
                    radius={
                      index === stackedSeries.length - 1
                        ? horizontal
                          ? [0, 4, 4, 0]
                          : [4, 4, 0, 0]
                        : [0, 0, 0, 0]
                    }
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          );
        }

        if (hasProjectStatusData) {
          return (
            <ResponsiveContainer width="100%" height={chartHeight}>
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: tickSize }}
                  interval={isCompact ? "preserveStartEnd" : 0}
                />
                <YAxis
                  width={yAxisWidth}
                  tick={{ fontSize: tickSize }}
                  tickFormatter={formatYAxis}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Bar
                  dataKey="unliquidatedOngoing"
                  fill="#3b82f6"
                  name="Ongoing"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="timeLapsed"
                  fill="#ef4444"
                  name="Time Lapsed"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="partialLiquidation"
                  fill="#eab308"
                  name="Partial Liquidation"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="liquidated"
                  fill="#22c55e"
                  name="Liquidated"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="terminated"
                  fill="#6b7280"
                  name="Terminated"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          );
        }

        if (hasMultipleSeries) {
          return (
            <ResponsiveContainer width="100%" height={chartHeight}>
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: tickSize }}
                  interval={isCompact ? "preserveStartEnd" : 0}
                />
                <YAxis
                  width={wideYAxisWidth}
                  tick={{ fontSize: tickSize }}
                  tickFormatter={formatYAxis}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Bar
                  dataKey="dost"
                  fill="#3b82f6"
                  name="DOST Funding"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="counterpart"
                  fill="#10b981"
                  name="Counterpart Funding"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          );
        }

        return (
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: tickSize }}
                interval={isCompact ? "preserveStartEnd" : 0}
              />
              <YAxis
                width={yAxisWidth}
                tick={{ fontSize: tickSize }}
                tickFormatter={formatYAxis}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar
                dataKey="value"
                fill="#3b82f6"
                radius={[4, 4, 0, 0]}
                shape={(props: any) => (
                  <ClickableBar {...props} drillDownPath={drillDownPath} />
                )}
              />
            </BarChart>
          </ResponsiveContainer>
        );
      }

      case "pie":
        return (
          <ResponsiveContainer width="100%" height={chartHeight}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="52%"
                innerRadius={0}
                outerRadius={isCompact ? 72 : 92}
                dataKey="value"
                nameKey="name"
                paddingAngle={1}
                isAnimationActive
                animationBegin={0}
                animationDuration={350}
                animationEasing="ease-out"
                labelLine={
                  isCompact ? false : { stroke: "#94a3b8", strokeWidth: 1 }
                }
                label={isCompact ? false : renderPieLabel}
              >
                {data.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={colors[entry.name] || "#94a3b8"}
                  />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        );

      case "line":
        return (
          <ResponsiveContainer width="100%" height={chartHeight}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: tickSize }}
                interval={isCompact ? "preserveStartEnd" : 0}
              />
              <YAxis
                yAxisId="left"
                width={yAxisWidth}
                tick={{ fontSize: tickSize }}
                tickFormatter={formatYAxis}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                width={wideYAxisWidth}
                tick={{ fontSize: tickSize }}
                tickFormatter={formatYAxis}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="count"
                stroke="#3b82f6"
                name="Projects"
                strokeWidth={2}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="funding"
                stroke="#10b981"
                name="DOST Funding"
                strokeWidth={2}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="counterpart"
                stroke="#f59e0b"
                name="Counterpart"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        );

      case "area":
        return (
          <ResponsiveContainer width="100%" height={chartHeight}>
            <AreaChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: tickSize }}
                interval={isCompact ? "preserveStartEnd" : 0}
              />
              <YAxis
                width={wideYAxisWidth}
                tick={{ fontSize: tickSize }}
                tickFormatter={formatYAxis}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Area
                type="monotone"
                dataKey="invested"
                stackId="1"
                stroke="#3b82f6"
                fill="#3b82f6"
                name="DOST Invested"
              />
              <Area
                type="monotone"
                dataKey="utilized"
                stackId="1"
                stroke="#22c55e"
                fill="#22c55e"
                name="Actual Utilized"
              />
              <Area
                type="monotone"
                dataKey="unexpended"
                stackId="1"
                stroke="#f59e0b"
                fill="#f59e0b"
                name="Unexpended"
              />
            </AreaChart>
          </ResponsiveContainer>
        );

      case "treemap":
        return (
          <ResponsiveContainer width="100%" height={chartHeight}>
            <Treemap
              data={data}
              dataKey="value"
              nameKey="name"
              stroke="#ffffff"
              aspectRatio={4 / 3}
              isAnimationActive={false}
              content={<StatusTreemapCell colors={colors} />}
            >
              <Tooltip content={<CustomTooltip />} />
            </Treemap>
          </ResponsiveContainer>
        );

      default:
        return null;
    }
  };

  if (!mounted) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base sm:text-lg">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <div
            className={`bg-muted rounded animate-pulse ${pixelHeightClass(chartHeight)}`}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="min-w-0 text-base leading-snug sm:text-lg">
            {title}
          </CardTitle>
          {showTrend && data[0]?.trend && (
            <TrendIndicator trend={data[0].trend} />
          )}
        </div>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState className={pixelHeightClass(chartHeight)} />
        ) : (
          <div
            className={`relative w-full min-w-0 overflow-hidden ${pixelHeightClass(chartHeight)}`}
          >
            {renderChart()}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface KPIComparisonProps {
  title: string;
  current: number;
  previous: number;
  format?: "number" | "currency";
  target?: number;
}

export function KPIComparison({
  title,
  current,
  previous,
  format = "number",
  target,
}: KPIComparisonProps) {
  const trend = previous > 0 ? ((current - previous) / previous) * 100 : 0;

  const formatValue = (value: number) => {
    if (format === "currency") {
      return formatCurrency(value);
    }
    return value.toLocaleString();
  };

  const progressPercentage = target ? (current / target) * 100 : null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{formatValue(current)}</div>

        <div className="flex items-center justify-between mt-2">
          <TrendIndicator trend={trend} />
          {progressPercentage !== null && (
            <Badge
              variant={
                progressPercentage >= 100
                  ? "default"
                  : progressPercentage >= 80
                    ? "secondary"
                    : "destructive"
              }
            >
              {progressPercentage.toFixed(0)}% of target
            </Badge>
          )}
        </div>

        {target && (
          <div className="mt-3">
            <div className="w-full bg-secondary rounded-full h-2">
              <div
                className={`bg-primary h-2 rounded-full transition-all duration-300 ${percentWidthClass(Math.min(progressPercentage || 0, 100))}`}
              />
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Target: {formatValue(target)}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
