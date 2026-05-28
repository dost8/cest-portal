import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageHeaderSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-7 w-48 max-w-full" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="h-full rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-8 w-8 rounded-lg" />
      </div>
      <Skeleton className="h-8 w-20" />
      <Skeleton className="h-3 w-28" />
    </div>
  );
}

export function KpiGridSkeleton({
  count = 4,
  cols = "sm:grid-cols-4",
}: {
  count?: number;
  cols?: string;
}) {
  return (
    <div
      className={cn(
        "grid auto-rows-fr grid-cols-1 gap-3 min-[560px]:grid-cols-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4",
        cols,
        "max-[480px]:grid-cols-1",
      )}
    >
      {Array.from({ length: count }).map((_, i) => (
        <KpiCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ToolbarSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 flex-1 min-w-0 rounded-md" />
        <Skeleton className="h-9 w-20 sm:w-28 rounded-md shrink-0" />
        <div className="hidden sm:block flex-1" />
        <Skeleton className="hidden sm:block h-9 w-24 rounded-md" />
        <Skeleton className="hidden sm:block h-9 w-28 rounded-md" />
      </div>
    </div>
  );
}

export function DataTableSkeleton({
  rows = 8,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-20" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 py-2 border-b border-border last:border-0"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 flex-1" />
            {Array.from({ length: Math.max(0, columns - 2) }).map((_, j) => (
              <Skeleton key={j} className="h-4 w-20" />
            ))}
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between pt-2">
        <Skeleton className="h-4 w-32" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-md" />
          <Skeleton className="h-8 w-8 rounded-md" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function ChartCardSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-48 w-full rounded-lg" />
    </div>
  );
}

export function FormSectionSkeleton({ fields = 6 }: { fields?: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-6">
      <Skeleton className="h-5 w-40" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailSectionSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <Skeleton className="h-5 w-40" />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-start gap-4">
            <Skeleton className="h-4 w-32 shrink-0" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TabsSkeleton({ tabs = 3 }: { tabs?: number }) {
  return (
    <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-muted w-full sm:w-fit">
      {Array.from({ length: tabs }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-20 sm:w-28 rounded-md" />
      ))}
    </div>
  );
}

export function BackButtonSkeleton() {
  return <Skeleton className="h-8 w-20 rounded-md" />;
}
