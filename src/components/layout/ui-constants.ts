export const KPI_COLORS = {
  slate: { color: "text-muted-foreground", bg: "bg-muted" },
  green: { color: "text-success", bg: "bg-success/10" },
  blue: { color: "text-info", bg: "bg-info/10" },
  yellow: { color: "text-warning", bg: "bg-warning/15" },
  red: { color: "text-destructive", bg: "bg-destructive/10" },
  orange: { color: "text-warning", bg: "bg-warning/15" },
  purple: {
    color: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-100 dark:bg-violet-950/35",
  },
  cyan: { color: "text-primary", bg: "bg-primary/10" },
  emerald: { color: "text-success", bg: "bg-success/10" },
  // Aliases for consistency
  total: { color: "text-muted-foreground", bg: "bg-muted" },
  success: { color: "text-success", bg: "bg-success/10" },
  info: { color: "text-info", bg: "bg-info/10" },
  warning: { color: "text-warning", bg: "bg-warning/15" },
  error: { color: "text-destructive", bg: "bg-destructive/10" },
} as const;

export const STATUS_COLORS = {
  ONGOING: "#22c55e",
  COMPLETED: "#3b82f6",
  SUSPENDED: "#eab308",
  TERMINATED: "#ef4444",
  CLEARED: "#14b8a6",
} as const;

// Brighter variants for dark backgrounds (charts on dark mode)
export const STATUS_COLORS_DARK = {
  ONGOING: "#4ade80",
  COMPLETED: "#60a5fa",
  SUSPENDED: "#fbbf24",
  TERMINATED: "#f87171",
  CLEARED: "#2dd4bf",
} as const;

export const LIQUIDATION_COLORS = {
  FULLY_LIQUIDATED: "#22c55e",
  PARTIALLY_LIQUIDATED: "#eab308",
  FOR_LIQUIDATION: "#3b82f6",
  UNLIQUIDATED: "#ef4444",
  CLEARED: "#14b8a6",
} as const;

export const LIQUIDATION_COLORS_DARK = {
  FULLY_LIQUIDATED: "#4ade80",
  PARTIALLY_LIQUIDATED: "#fbbf24",
  FOR_LIQUIDATION: "#60a5fa",
  UNLIQUIDATED: "#f87171",
  CLEARED: "#2dd4bf",
} as const;

/** Returns the right status/liquidation color set based on the current theme. */
export function getStatusColor(
  status: keyof typeof STATUS_COLORS,
  isDark: boolean,
): string {
  return isDark ? STATUS_COLORS_DARK[status] : STATUS_COLORS[status];
}

export function getLiquidationColor(
  status: keyof typeof LIQUIDATION_COLORS,
  isDark: boolean,
): string {
  return isDark ? LIQUIDATION_COLORS_DARK[status] : LIQUIDATION_COLORS[status];
}

export const NOTIFICATION_COLORS = {
  kpi: {
    total: { icon: "text-muted-foreground", bg: "bg-muted" },
    sent: { icon: "text-success", bg: "bg-success/10" },
    failed: { icon: "text-destructive", bg: "bg-destructive/10" },
    email: { icon: "text-info", bg: "bg-info/10" },
  },
  status: {
    sent: "border-success/20 bg-success/10 text-success",
    delivered: "border-success/20 bg-success/10 text-success",
    failed: "border-destructive/20 bg-destructive/10 text-destructive",
    bounced: "border-destructive/20 bg-destructive/10 text-destructive",
    pending: "border-warning/25 bg-warning/15 text-warning",
    default: "border-border bg-muted text-muted-foreground",
  },
} as const;

// Standardized badge color helpers for status indicators
export const BADGE_COLORS = {
  green: "bg-success/10 text-success",
  blue: "bg-info/10 text-info",
  yellow: "bg-warning/15 text-warning",
  red: "bg-destructive/10 text-destructive",
  purple:
    "bg-violet-100 text-violet-700 dark:bg-violet-950/35 dark:text-violet-300",
  orange: "bg-warning/15 text-warning",
} as const;
