/** Helpers for replacing inline React style attributes with static classes. */
import { cn } from "@/lib/utils";

const percentWidthClasses: Record<number, string> = {
  0: "w-0",
  5: "w-[5%]",
  10: "w-[10%]",
  15: "w-[15%]",
  20: "w-[20%]",
  25: "w-1/4",
  30: "w-[30%]",
  35: "w-[35%]",
  40: "w-[40%]",
  45: "w-[45%]",
  50: "w-1/2",
  55: "w-[55%]",
  60: "w-3/5",
  65: "w-[65%]",
  70: "w-[70%]",
  75: "w-3/4",
  80: "w-4/5",
  85: "w-[85%]",
  90: "w-[90%]",
  95: "w-[95%]",
  100: "w-full",
};

const heightClasses: Record<number, string> = {
  120: "h-[120px]",
  160: "h-[160px]",
  200: "h-[200px]",
  240: "h-[240px]",
  280: "h-[280px]",
  300: "h-[300px]",
  320: "h-[320px]",
  360: "h-[360px]",
  400: "h-[400px]",
  440: "h-[440px]",
  480: "h-[480px]",
  520: "h-[520px]",
  560: "h-[560px]",
  600: "h-[600px]",
  640: "h-[640px]",
  680: "h-[680px]",
  720: "h-[720px]",
  760: "h-[760px]",
  800: "h-[800px]",
  840: "h-[840px]",
  880: "h-[880px]",
  920: "h-[920px]",
  960: "h-[960px]",
};

const chartTextColorClasses: Record<string, string> = {
  "#0088fe": "text-sky-600 dark:text-sky-400",
  "#00c49f": "text-emerald-600 dark:text-emerald-400",
  "#ffbb28": "text-amber-600 dark:text-amber-400",
  "#ff8042": "text-orange-600 dark:text-orange-400",
  "#8884d8": "text-violet-600 dark:text-violet-400",
  "#22c55e": "text-green-600 dark:text-green-400",
  "#4ade80": "text-green-500 dark:text-green-300",
  "#ef4444": "text-red-600 dark:text-red-400",
  "#f87171": "text-red-500 dark:text-red-300",
  "#3b82f6": "text-blue-600 dark:text-blue-400",
  "#60a5fa": "text-blue-500 dark:text-blue-300",
  "#eab308": "text-yellow-600 dark:text-yellow-400",
  "#fbbf24": "text-amber-600 dark:text-amber-400",
  "#10b981": "text-emerald-600 dark:text-emerald-400",
  "#f59e0b": "text-amber-600 dark:text-amber-400",
  "#14b8a6": "text-teal-600 dark:text-teal-400",
  "#2dd4bf": "text-teal-500 dark:text-teal-300",
  "#6b7280": "text-gray-600 dark:text-gray-400",
  "#64748b": "text-slate-600 dark:text-slate-400",
  "#94a3b8": "text-slate-500 dark:text-slate-400",
};

const chartBgColorClasses: Record<string, string> = {
  "#0088fe": "bg-sky-500",
  "#00c49f": "bg-emerald-500",
  "#ffbb28": "bg-amber-400",
  "#ff8042": "bg-orange-500",
  "#8884d8": "bg-violet-500",
  "#22c55e": "bg-green-500",
  "#4ade80": "bg-green-400",
  "#ef4444": "bg-red-500",
  "#f87171": "bg-red-400",
  "#3b82f6": "bg-blue-500",
  "#60a5fa": "bg-blue-400",
  "#eab308": "bg-yellow-500",
  "#fbbf24": "bg-amber-400",
  "#10b981": "bg-emerald-500",
  "#f59e0b": "bg-amber-500",
  "#14b8a6": "bg-teal-500",
  "#2dd4bf": "bg-teal-400",
  "#6b7280": "bg-gray-500",
  "#64748b": "bg-slate-500",
  "#94a3b8": "bg-slate-400",
};

export function percentWidthClass(percent: number): string {
  const clamped = Math.max(
    0,
    Math.min(100, Number.isFinite(percent) ? percent : 0),
  );
  const bucket = Math.round(clamped / 5) * 5;
  return percentWidthClasses[bucket] ?? "w-0";
}

export function minPercentWidthClass(percent: number, minimum = 5): string {
  return percentWidthClass(
    Number.isFinite(percent) ? Math.max(percent, minimum) : minimum,
  );
}

export function pixelHeightClass(height: number, fallback = 300): string {
  const safeHeight = Number.isFinite(height) && height > 0 ? height : fallback;
  const bucket = Math.max(120, Math.min(960, Math.round(safeHeight / 40) * 40));
  return heightClasses[bucket] ?? heightClasses[fallback] ?? "h-[300px]";
}

export function chartTextColorClass(color: unknown): string {
  if (typeof color !== "string") return "text-foreground";
  return chartTextColorClasses[color.toLowerCase()] ?? "text-foreground";
}

export function chartBgColorClass(color: unknown): string {
  if (typeof color !== "string") return "bg-slate-400";
  return chartBgColorClasses[color.toLowerCase()] ?? "bg-slate-400";
}

export function cx(...inputs: Parameters<typeof cn>): string {
  return cn(...inputs);
}
